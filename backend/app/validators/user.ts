import vine from '@vinejs/vine'

const email = () => vine.string().email().maxLength(254)
const password = () => vine.string().minLength(8).maxLength(32)

export const signupValidator = vine.create({
  firstName: vine.string().trim().maxLength(30),
  lastName: vine.string().trim().maxLength(30),
  nickName: vine
    .string()
    .trim()
    .maxLength(15)
    .regex(/^[\p{L}\p{N}_]+$/u)
    .unique({ table: 'users', column: 'nick_name' }),
  email: email().unique({ table: 'users', column: 'email' }),
  password: password(),
  passwordConfirmation: password().sameAs('password'),
})

// identifier => email alebo nickname
export const loginValidator = vine.create({
  identifier: vine.string().trim(),
  password: vine.string(),
})

export const settingsValidator = vine.create({
  notifyOnlyMentions: vine.boolean(),
})

export const statusValidator = vine.create({
  status: vine.enum(['online', 'dnd', 'offline']),
})

// uprava profilu - nick a email musia byt unikatne
export const updateProfileValidator = vine.create({
  firstName: vine.string().trim().minLength(1).maxLength(30),
  lastName: vine.string().trim().minLength(1).maxLength(30),
  nickName: vine
    .string()
    .trim()
    .maxLength(15)
    .regex(/^[\p{L}\p{N}_]+$/u)
    .unique({
      table: 'users',
      column: 'nick_name',
      filter: (db, _value, field) => {
        db.whereNot('id', field.meta.userId)
      },
    }),
  email: email().unique({
    table: 'users',
    column: 'email',
    filter: (db, _value, field) => {
      db.whereNot('id', field.meta.userId)
    },
  }),
  // profilovka
  avatarUrl: vine
    .string()
    .maxLength(200_000)
    .regex(/^data:image\/(png|jpeg|webp);base64,/)
    .nullable()
    .optional(),
})
