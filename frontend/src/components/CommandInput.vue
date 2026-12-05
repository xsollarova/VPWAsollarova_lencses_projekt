<template>
  <div class="command-input">
    <q-card v-if="mentionSuggestions.length" class="command-suggestions text-dark">
      <q-list dense>
        <q-item
          v-for="member in mentionSuggestions"
          :key="member"
          clickable
          @mousedown.prevent
          @click="pickMention(member)"
        >
          <q-item-section>
            <q-item-label><b>@{{ member }}</b></q-item-label>
          </q-item-section>
        </q-item>
      </q-list>
    </q-card>

    <!-- zoznam prikazov ked sprava zacina na / -->
    <q-card v-else-if="suggestions.length" class="command-suggestions text-dark">
      <q-list dense>
        <q-item
          v-for="command in suggestions"
          :key="command.name"
          clickable
          @click="pickCommand(command)"
        >
          <q-item-section>
            <q-item-label>
              <b>{{ command.name }}</b> <span class="text-grey-7">{{ command.args }}</span>
            </q-item-label>
            <q-item-label caption>{{ command.description }}</q-item-label>
          </q-item-section>
        </q-item>
      </q-list>
    </q-card>

    <q-input
      ref="inputRef"
      v-model="text"
      outlined
      dense
      bg-color="white"
      placeholder="Write a message or /command"
      @update:model-value="updateMentionCursor"
      @keyup="updateMentionCursor"
      @click="updateMentionCursor"
      @keydown.enter.prevent="send"
    >
      <template #append>
        <q-btn flat dense round icon="send" color="primary" @click="send" />
      </template>
    </q-input>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useChatStore } from '@/stores/chat'

const chat = useChatStore()
const text = ref('')
const inputRef = ref(null)
const cursorPosition = ref(0)

// kazda zmena textu sa posle ostatnym clenom kanala ("is typing" + nahlad)
watch(text, (value) => chat.updateDraft(value))
// prepnutie kanala => rozpisany text patri novemu kanalu
watch(
  () => chat.activeChannelId,
  () => chat.updateDraft(text.value),
)

// zoznam moznych prikazov
const COMMANDS = [
  { name: '/join', args: 'channelName [private/public]', description: 'Join or create a channel' },
  { name: '/invite', args: 'nickName', description: 'Invite a user to this channel' },
  { name: '/revoke', args: 'nickName', description: 'Remove a user from a private channel (admin)' },
  { name: '/kick', args: 'nickName', description: 'Vote to kick a user (admin bans immediately without voting)' },
  { name: '/list', args: '', description: 'Show members of a channel' },
  { name: '/cancel', args: '', description: 'Leave a channel (admin deletes channel)' },
  { name: '/quit', args: '', description: 'Delete a channel (only channel admin)' },
]

// zobrazi len mozne prikazy na zaklade napisaneho textu
const suggestions = computed(() => {
  if (!text.value.startsWith('/') || text.value.includes(' ')) return []
  return COMMANDS.filter((command) => command.name.startsWith(text.value.toLowerCase()))
})

const activeMention = computed(() => {
  const beforeCursor = text.value.slice(0, cursorPosition.value)
  return beforeCursor.match(/(^|[\s([{])@([^\s@]*)$/u)
})

const mentionSuggestions = computed(() => {
  if (!activeMention.value) return []

  const query = activeMention.value[2].toLowerCase()
  return (chat.activeChannel?.members ?? [])
    .filter((member) => member.toLowerCase().startsWith(query))
    .sort((a, b) => a.localeCompare(b))
})

function updateMentionCursor() {
  const nativeInput = inputRef.value?.$el.querySelector('input')
  cursorPosition.value = nativeInput?.selectionStart ?? text.value.length
}

// vyber prikazu kliknutim
function pickCommand(command) {
  text.value = command.args ? `${command.name} ` : command.name
  inputRef.value.focus()
}

async function pickMention(nickname) {
  const match = activeMention.value
  if (!match) return

  const cursor = cursorPosition.value
  const start = cursor - match[0].length + match[1].length
  let end = cursor
  while (end < text.value.length && /[\p{L}\p{N}_]/u.test(text.value[end])) end++

  const suffix = text.value.slice(end)
  const separator = suffix && /^\s/.test(suffix) ? '' : ' '
  const insertion = `@${nickname}${separator}`
  text.value = `${text.value.slice(0, start)}${insertion}${suffix}`

  await nextTick()
  const nativeInput = inputRef.value?.$el.querySelector('input')
  const nextCursor = start + insertion.length
  nativeInput?.setSelectionRange(nextCursor, nextCursor)
  inputRef.value.focus()
  cursorPosition.value = nextCursor
}

function send() {
  // doplnenie nicku enterom ak este nie je napisany cely
  const typed = activeMention.value?.[2].toLowerCase()
  const isComplete = mentionSuggestions.value.some((member) => member.toLowerCase() === typed)
  if (mentionSuggestions.value.length && !isComplete) {
    pickMention(mentionSuggestions.value[0])
    return
  }

  chat.handleInput(text.value)
  text.value = ''
  cursorPosition.value = 0
}
</script>