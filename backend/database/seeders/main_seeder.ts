import { BaseSeeder } from '@adonisjs/lucid/seeders'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import User from '#models/user'
import Channel, { sqlNow } from '#models/channel'
import Invitation from '#models/invitation'
import { resolveMentionedUserIds } from '#services/message_mentions'

// spolocne heslo pre vsetky testovacie ucty
const PASSWORD = 'heslo1234'

const USERS = [
  { firstName: 'Tomáš', lastName: 'Kováč', nickName: 'tomas', status: 'online' },
  { firstName: 'Lucia', lastName: 'Horváthová', nickName: 'lucka', status: 'online' },
  { firstName: 'Jakub', lastName: 'Novák', nickName: 'kubo', status: 'online' },
  { firstName: 'Zuzana', lastName: 'Bieliková', nickName: 'zuzka', status: 'online' },
  { firstName: 'Martin', lastName: 'Šimko', nickName: 'mato', status: 'dnd' },
  { firstName: 'Petra', lastName: 'Vargová', nickName: 'petra', status: 'offline' },
]

// [kto, text, pred kolkymi dnami, cas]
type SeedMessage = [string, string, number, string]

const CHANNELS: {
  name: string
  type: 'public' | 'private'
  admin: string
  members: string[]
  messages: SeedMessage[]
}[] = [
  {
    name: 'general',
    type: 'public',
    admin: 'tomas',
    members: ['tomas', 'lucka', 'kubo', 'zuzka', 'mato', 'petra'],
    messages: [
      ['tomas', 'ahojte, spravil som general, nech máme kde písať', 4, '18:02'],
      ['lucka', 'super, konečne nie messenger', 4, '18:04'],
      ['kubo', 'čaute', 4, '18:05'],
      ['zuzka', 'ahoj', 4, '18:07'],
      ['mato', 'zdravím', 4, '18:15'],
      ['tomas', 'kto ide zajtra na prednášku z VPWA?', 4, '20:31'],
      ['lucka', 'ja idem, aj tak sa potrebujem spýtať na tie websockety', 4, '20:33'],
      ['petra', 'aj ja idem, môžeme potom ísť spolu na obed', 4, '20:52'],
      ['zuzka', 'počul niekto, či bude zápočet aj z teórie?', 4, '21:47'],
      ['mato', 'vraj len praktický, ale nedám za to ruku', 4, '21:50'],
      ['tomas', '@zuzka minulý rok bola aj teória, ale len 2 otázky', 4, '21:52'],
      ['zuzka', 'ok díky, tak sa na to pozriem cez víkend', 4, '22:05'],
      ['kubo', 'ráno som zaspal ako vždy', 3, '09:12'],
      ['lucka', 'kubo a zaspal, aké prekvapenie', 3, '09:14'],
      ['petra', 'má niekto poznámky z utorka? chýbala som', 3, '10:30'],
      ['lucka', '@petra pošlem ti ich večer', 3, '10:41'],
      ['petra', 'zlatá si', 3, '10:42'],
      ['mato', 'dnes o 18:00 futbal, kto ide? píšte do #futbal', 3, '12:05'],
      ['tomas', 'ja som za', 3, '12:10'],
      ['kubo', 'idem, ak nebude pršať', 3, '12:22'],
      ['zuzka', 'vie niekto, kde je dnes cvičenie? v rozvrhu je iná miestnosť', 3, '13:48'],
      ['tomas', 'presunuli to do 3.07', 3, '13:50'],
      ['zuzka', 'ďakujem', 3, '13:51'],
      ['lucka', 'btw kafe v bufete zdraželo na 1,50', 3, '15:20'],
      ['mato', 'to je zločin', 3, '15:21'],
      ['kubo', 'odteraz nosím termosku', 3, '15:25'],
      ['petra', 'ide dnes niekto do knižnice? musím sa učiť na DBS', 2, '10:05'],
      ['lucka', 'ja idem okolo 14', 2, '10:12'],
      ['petra', 'tak sa tam stretneme', 2, '10:13'],
      ['tomas', 'projekt sa odovzdáva do nedele do polnoci, však?', 2, '16:40'],
      ['kubo', 'hej, do 23:59 v AISe', 2, '16:44'],
      ['tomas', 'dobre, ešte stíham', 2, '16:45'],
      ['mato', '@tomas ty stíhaš vždy, ale až v poslednej minúte', 2, '16:51'],
      ['tomas', 'tradícia sa musí dodržať', 2, '16:53'],
      ['zuzka', 'má niekto nabíjačku na usb-c? som v 1.40', 2, '19:10'],
      ['kubo', 'mám, prídem', 2, '19:12'],
      ['zuzka', 'si kráľ', 2, '19:25'],
      ['lucka', 'dnes večer pozeráme film u mňa, kto chce, nech sa ozve', 1, '14:30'],
      ['petra', 'ja!', 1, '14:31'],
      ['zuzka', 'ja tiež, donesiem chipsy', 1, '14:36'],
      ['kubo', 'prídem po futbale', 1, '14:50'],
      ['mato', 'ja dnes nemôžem, mám zmenu v práci', 1, '15:02'],
      ['lucka', 'škoda, nabudúce', 1, '15:05'],
      ['tomas', 'idem aj ja, o koľkej?', 1, '16:20'],
      ['lucka', 'okolo 20:00', 1, '16:22'],
    ],
  },
  {
    name: 'vpwa-projekt',
    type: 'private',
    admin: 'lucka',
    members: ['lucka', 'kubo', 'tomas'],
    messages: [
      ['lucka', 'tak si to rozdeľme, ja beriem backend kanálov', 4, '17:00'],
      ['kubo', 'ja spravím login a registráciu', 4, '17:03'],
      ['tomas', 'ja frontend správ a infinite scroll', 4, '17:05'],
      ['lucka', '@kubo nezabudni na potvrdenie hesla pri registrácii', 4, '17:08'],
      ['kubo', 'jasné, už to tam je', 4, '17:20'],
      ['tomas', 'pushol som prvú verziu, pozrite sa niekto', 2, '22:15'],
      ['lucka', 'pozriem zajtra ráno', 2, '22:30'],
      ['lucka', 'vyzerá to dobre, len scroll trochu skáče', 1, '09:40'],
      ['tomas', 'opravím', 1, '09:55'],
      ['kubo', 'kedy sa stretneme dať to dokopy?', 1, '18:05'],
      ['lucka', 'štvrtok po cvičení?', 1, '18:07'],
      ['tomas', 'ok', 1, '18:10'],
    ],
  },
  {
    name: 'futbal',
    type: 'public',
    admin: 'mato',
    members: ['mato', 'kubo', 'tomas', 'petra'],
    messages: [
      ['mato', 'dnes 18:00 na ihrisku pri internáte', 3, '12:00'],
      ['kubo', 'beriem loptu', 3, '12:15'],
      ['tomas', 'ja prídem trochu neskôr', 3, '12:18'],
      ['petra', 'môžem prísť aj ja? nie som dobrá, ale rada si zahrám', 3, '13:02'],
      ['mato', 'jasné, čím viac, tým lepšie', 3, '13:05'],
      ['kubo', 'tak 5 na 5, ak príde ešte niekto', 3, '13:10'],
      ['mato', '@tomas nezabudni dresy, máš ich od minula', 3, '16:30'],
      ['tomas', 'mám, beriem', 3, '16:41'],
    ],
  },
  {
    name: 'random',
    type: 'public',
    admin: 'zuzka',
    members: ['zuzka', 'lucka', 'petra', 'kubo'],
    messages: [
      ['zuzka', 'dnes som v električke videla psa v bunde', 2, '08:20'],
      ['lucka', 'fotka alebo sa to nestalo', 2, '08:24'],
      ['zuzka', 'nestihla som :(', 2, '08:25'],
      ['petra', 'odporučí niekto dobrý seriál?', 1, '21:10'],
      ['kubo', 'dark, ak si ho ešte nevidela', 1, '21:14'],
      ['petra', 'videla, ale dobrý tip', 1, '21:15'],
      ['lucka', '@petra skús severance', 1, '21:30'],
      ['petra', 'díky, pozriem', 1, '21:32'],
    ],
  },
]

export default class extends BaseSeeder {
  async run() {
    const now = DateTime.local()

    // cas spravy
    const at = (daysAgo: number, time: string) => {
      const [hour, minute] = time.split(':').map(Number)
      return now.minus({ days: daysAgo }).set({ hour, minute, second: 0, millisecond: 0 })
    }

    // pouzivatelia
    const users = new Map<string, User>()
    for (const data of USERS) {
      const user = await User.create({
        ...data,
        email: `${data.nickName}@test.sk`,
        password: PASSWORD,
      })
      users.set(data.nickName, user)
    }

    for (const data of CHANNELS) {
      const [, , lastDays, lastTime] = data.messages[data.messages.length - 1]

      const channel = await Channel.create({
        name: data.name,
        type: data.type,
        adminId: users.get(data.admin)!.id,
        lastActivityAt: at(lastDays, lastTime),
      })

      // clenovia kanala
      const members = data.members.map((nick) => users.get(nick)!)
      await db.table('channel_members').multiInsert(
        members.map((member) => ({
          channel_id: channel.id,
          user_id: member.id,
          joined_at: sqlNow(at(5, '12:00')),
        }))
      )

      // spravy
      for (const [nick, text, daysAgo, time] of data.messages) {
        const [messageId] = await db.table('messages').insert({
          channel_id: channel.id,
          sender_id: users.get(nick)!.id,
          text,
          created_at: sqlNow(at(daysAgo, time)),
        })

        // @zmienky do tabulky message_mentions
        const mentionedIds = resolveMentionedUserIds(text, members)
        if (mentionedIds.length) {
          await db.table('message_mentions').multiInsert(
            mentionedIds.map((userId) => ({ message_id: messageId, user_id: userId }))
          )
        }
      }
    }

    // nevybavena pozvanka
    const vpwa = await Channel.findByOrFail('name', 'vpwa-projekt')
    await Invitation.create({
      channelId: vpwa.id,
      invitedUserId: users.get('zuzka')!.id,
      invitedById: users.get('lucka')!.id,
      status: 'pending',
    })
  }
}