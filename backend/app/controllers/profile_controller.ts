import UserTransformer from '#transformers/user_transformer'
import type { HttpContext } from '@adonisjs/core/http'
import { settingsValidator, statusValidator, updateProfileValidator } from '#validators/user'
import ws from '#services/ws'

export default class ProfileController {
  async show({ auth, serialize }: HttpContext) {
    return serialize(UserTransformer.transform(auth.getUserOrFail()))
  }

  // uprava profilu (meno, priezvisko, nick, email, profilovka)
  async update({ auth, request, serialize }: HttpContext) {
    const user = auth.getUserOrFail()
    const data = await request.validateUsing(updateProfileValidator, {
      meta: { userId: user.id },
    })

    user.firstName = data.firstName
    user.lastName = data.lastName
    user.nickName = data.nickName
    user.email = data.email
    if (data.avatarUrl !== undefined) user.avatarUrl = data.avatarUrl
    await user.save()

    ws.toUsers(await ws.coMemberIds(user.id), 'channels:changed')
    return serialize(UserTransformer.transform(user))
  }

  // stav online / dnd / offline - zobrazuje sa ostatnym pouzivatelom
  async status({ auth, request, serialize }: HttpContext) {
    const user = auth.getUserOrFail()
    const { status } = await request.validateUsing(statusValidator)
    user.status = status
    await user.save()

    ws.toUsers(await ws.coMemberIds(user.id), 'user:status', {
      userId: user.id,
      nickName: user.nickName,
      status,
    })
    return serialize(UserTransformer.transform(user))
  }

  // notifikacie iba pre spravy adresovane pouzivatelovi
  async settings({ auth, request, serialize }: HttpContext) {
    const user = auth.getUserOrFail()
    const { notifyOnlyMentions } = await request.validateUsing(settingsValidator)
    user.notifyOnlyMentions = notifyOnlyMentions
    await user.save()
    return serialize(UserTransformer.transform(user))
  }
}