import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'
import Channel from '#models/channel'
import Message from '#models/message'
import { messageHistoryValidator, sendMessageValidator } from '#validators/message'
import ws from '#services/ws'
import { resolveMentionedUserIds } from '#services/message_mentions'

// kolko sprav sa posle naraz
const PAGE_SIZE = 20

function fail(response: HttpContext['response'], status: number, message: string) {
  return response.status(status).send({ errors: [{ message }] })
}

// tvar spravy, ktory posielame frontendu
function serializeMessage(message: Message, additionalRecipientIds: number[] = []) {
  return {
    id: message.id,
    channelId: message.channelId,
    senderId: message.senderId,
    sender: message.sender.nickName,
    text: message.text,
    createdAt: message.createdAt.toISO(),
    recipientIds: [
      ...new Set([
        ...message.recipients.map((recipient) => recipient.id),
        ...additionalRecipientIds,
      ]),
    ],
  }
}

export default class MessagesController {
  // ziskanie poslednych 20 sprav
  async index({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const channel = await Channel.find(params.id)
    if (!channel || !(await channel.hasMember(user.id))) {
      return fail(response, 403, 'You are not a member of this channel.')
    }
    await channel.load('members')

    const { before } = await request.validateUsing(messageHistoryValidator, {
      data: request.qs(),
    })

    const query = Message.query()
      .where('channel_id', channel.id)
      .preload('sender')
      .preload('recipients')
      .orderBy('id', 'desc')
      .limit(PAGE_SIZE + 1)
    if (before) query.where('id', '<', before)

    const rows = await query
    const hasMore = rows.length > PAGE_SIZE
    const page = rows.slice(0, PAGE_SIZE).reverse()

    return {
      data: page.map((message) =>
        serializeMessage(message, resolveMentionedUserIds(message.text, channel.members))
      ),
      hasMore,
    }
  }

  // odoslanie spravy do kanalu
  async store({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const channel = await Channel.find(params.id)
    if (!channel || !(await channel.hasMember(user.id))) {
      return fail(response, 403, 'You are not a member of this channel.')
    }

    const { text } = await request.validateUsing(sendMessageValidator)
    await channel.load('members')

    const message = await Message.create({
      channelId: channel.id,
      senderId: user.id,
      text,
    })

    // nova sprava = kanal je aktivny (kvoli zaniku po 30 dnoch)
    channel.lastActivityAt = DateTime.local()
    await channel.save()

    await message.load('sender')
    const recipientIds = resolveMentionedUserIds(text, channel.members)
    if (recipientIds.length) {
      await message.related('recipients').attach(recipientIds)
    }
    await message.load('recipients')
    const data = serializeMessage(message)

    // real-time poslanie vsetkym clenom kanala okrem tych, co su offline
    // (offline pouzivatel si po prepnuti do online kanaly nacita znova)
    await ws.toOnlineUsers(await ws.memberIds(channel.id), 'message:new', data)

    return response.created({ data })
  }
}