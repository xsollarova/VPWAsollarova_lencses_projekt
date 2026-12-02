<template>
  
  <q-page class="chat-page column" :style-fn="pageHeight">
    <div class="text-h6 q-px-md q-pt-md q-pb-sm">
      {{ chat.activeChannel?.name }}
    </div>

    <div ref="scrollBox" class="chat-scroll scroll col q-px-md">
      
      <q-infinite-scroll
        :key="chat.activeChannelId"
        reverse
        :offset="100"
        :disable="!ready"
        @load="loadOlderMessages"
      >
        <template #loading>
          <div class="row justify-center q-my-md">
            <q-spinner-dots color="primary" size="40px" />
          </div>
        </template>

        <div
          v-for="msg in visibleMessages"
          :key="msg.id"
          class="q-mb-sm"
          :class="{
            'chat-message--mentioned': msg.recipientIds?.includes(chat.currentUser.id),
          }"
        >
          <div v-if="msg.sender === 'system'" class="text-grey-7 text-italic">
            {{ msg.text }}
          </div>
          <div v-else class="chat-message">
            <!-- profilovka + status -->
            <UserAvatar :nick-name="msg.sender" size="36px" />
            <div class="chat-message__body">
              <b>{{ msg.sender }}</b>
              <small class="text-grey-8 q-ml-xs">{{ msg.dateTime }}</small>
              <div>{{ msg.text }}</div>
            </div>
          </div>
        </div>
      </q-infinite-scroll>
    </div>

    <!-- nahlad na nick ktory pise a co pise -->
    <div class="chat-typing text-grey-7 q-px-md">
      <template v-if="typingUsers.length">
        <template v-for="(user, index) in typingUsers" :key="user.userId">
          <span v-if="index > 0">{{ index === typingUsers.length - 1 ? '\u00a0and\u00a0' : ',\u00a0' }}</span>
          <q-btn
            flat
            dense
            no-caps
            class="chat-typing__button"
            :label="user.nickName"
            :title="`See what ${user.nickName} is typing`"
            @click="openTypingPreview(user.userId)"
          />
        </template>
        <span>{{ typingUsers.length === 1 ? '\u00a0is typing...' : '\u00a0are typing...' }}</span>
      </template>
    </div>

    <q-dialog v-model="typingPreviewOpen">
      <q-card style="width: 360px; max-width: 90vw">
        <q-card-section class="row items-center q-gutter-sm">
          <UserAvatar :nick-name="previewUser?.nickName ?? lastPreviewNick" size="36px" />
          <div class="text-subtitle1">
            {{ previewUser?.nickName ?? lastPreviewNick }}
            {{ previewUser ? 'is typing' : 'stopped typing' }}
          </div>
        </q-card-section>
        <q-card-section class="typing-preview">
          {{ previewUser?.text || '...' }}
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="Close" v-close-popup />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup>
import { computed, ref, watch, nextTick } from 'vue'
import { useChatStore } from '@/stores/chat'
import UserAvatar from '@/components/UserAvatar.vue'

const chat = useChatStore()
const scrollBox = ref(null)
const typingPreviewOpen = ref(false)
const previewUserId = ref(null)
const lastPreviewNick = ref('')

const typingUsers = computed(() => chat.activeTypingUsers)

// rozpisany text vybraneho pouzivatela
const previewUser = computed(() =>
  typingUsers.value.find((user) => user.userId === previewUserId.value),
)

function openTypingPreview(userId) {
  previewUserId.value = userId
  lastPreviewNick.value = typingUsers.value.find((u) => u.userId === userId)?.nickName ?? ''
  typingPreviewOpen.value = true
}

// infinite scroll je vypnuty => kym sa nenacitaju spravy kanala
const ready = ref(false)

const visibleMessages = computed(() => chat.activeMessages)

// pri prepnuti kanala zavrieme nahlad
watch(
  () => chat.activeChannelId,
  () => {
    typingPreviewOpen.value = false
  },
)

function pageHeight(offset, height) {
  return { height: `${height - offset}px` }
}

async function scrollToBottom() {
  await nextTick()
  await new Promise(requestAnimationFrame)
  if (scrollBox.value) scrollBox.value.scrollTop = scrollBox.value.scrollHeight
}

// pri prepnuti kanala nacita jeho poslednych 20 sprav z backendu
watch(
  () => chat.activeChannelId,
  async (channelId) => {
    ready.value = false
    if (!channelId) return
    await chat.loadMessages(channelId)
    await scrollToBottom()
    ready.value = true
  },
  { immediate: true },
)

// pri novej sprave sa scrollne dole
watch(() => chat.activeMessages.at(-1)?.id, scrollToBottom)

// scroll hore => nacita starsie spravy z backendu
async function loadOlderMessages(index, done) {
  const hasMore = await chat.loadOlderMessages(chat.activeChannelId)
  done(!hasMore)
}
</script>