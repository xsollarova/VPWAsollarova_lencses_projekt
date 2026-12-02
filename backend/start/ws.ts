import app from '@adonisjs/core/services/app'
import { Secret } from '@adonisjs/core/helpers'
import ws from '#services/ws'
import User from '#models/user'

type TypingPayload = { channelId?: unknown; text?: unknown }

// maximalna dlzka rozpisaneho textu
const MAX_DRAFT = 2000

app.ready(() => {
  ws.boot()
  const io = ws.io!

  // pripojenie prihlaseneho pouzivatela
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token
      const accessToken = await User.accessTokens.verify(new Secret(token))
      if (!accessToken) return next(new Error('Unauthorized'))
      socket.data.userId = Number(accessToken.tokenableId)
      // kanaly, v ktorych pouzivatel prave nieco pise
      socket.data.typingIn = new Set<number>()
      next()
    } catch {
      next(new Error('Unauthorized'))
    }
  })

  // posle ostatnym clenom kanala rozpisany text 
  async function relayTyping(userId: number, channelId: number, text: string) {
    const user = await User.find(userId)
    if (!user) return
    const others = (await ws.memberIds(channelId)).filter((id) => id !== userId)
    await ws.toOnlineUsers(others, 'typing', {
      channelId,
      userId,
      nickName: user.nickName,
      text,
    })
  }

  io.on('connection', (socket) => {
    const userId: number = socket.data.userId
    const typingIn: Set<number> = socket.data.typingIn

    socket.join(`user:${userId}`)

    // "xx is typing" + zivy nahlad rozpisanej spravy
    socket.on('typing', async (payload: TypingPayload) => {
      const channelId = Number(payload?.channelId)
      if (!Number.isInteger(channelId)) return
      const text = typeof payload?.text === 'string' ? payload.text.slice(0, MAX_DRAFT) : ''

      // pise iba clen kanala a prikazy sa neukazuju
      if (!(await ws.isMember(channelId, userId))) return
      const visibleText = text.trimStart().startsWith('/') ? '' : text

      if (visibleText.trim()) typingIn.add(channelId)
      else if (typingIn.has(channelId)) typingIn.delete(channelId)
      else return

      await relayTyping(userId, channelId, visibleText)
    })

    // odpojenie => vo vsetkych kanaloch prestal pisat
    socket.on('disconnect', async () => {
      for (const channelId of typingIn) {
        await relayTyping(userId, channelId, '')
      }
      typingIn.clear()
    })
  })
})