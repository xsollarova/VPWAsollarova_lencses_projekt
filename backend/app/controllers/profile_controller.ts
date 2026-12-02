import UserTransformer from '#transformers/user_transformer'
import type { HttpContext } from '@adonisjs/core/http'
import { settingsValidator } from '#validators/user'

export default class ProfileController {
  async show({ auth, serialize }: HttpContext) {
    return serialize(UserTransformer.transform(auth.getUserOrFail()))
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