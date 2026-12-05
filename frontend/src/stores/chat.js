import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { Notify, AppVisibility } from 'quasar'
import { io } from 'socket.io-client'
import { api } from '@/boot/axios'

// max znakov v notifikacii
const NOTIFICATION_TEXT_LENGTH = 100

// popisy stavov
export const STATUS_LABELS = {
  online: 'Online',
  dnd: 'Do not disturb',
  offline: 'Offline',
}

export const useChatStore = defineStore('chat', () => {
  
  // prihlaseny pouzivatel => naplnime po logine/registri
  const emptyUser = () => ({
    id: null,
    firstName: '',
    lastName: '',
    nickName: '',
    email: '',
    avatarUrl: '',
    status: 'online', // online | dnd | offline
    notifyOnlyDirectMessages: false,
  })
  const currentUser = ref(emptyUser())
  const isLoggedIn = computed(() => currentUser.value.id !== null)

  // prevedieme usera z backendu => na frontend
  function setUserFromApi(user) {
    currentUser.value = {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      nickName: user.nickName,
      email: user.email,
      avatarUrl: user.avatarUrl ?? '',
      status: user.status ?? 'online',
      notifyOnlyDirectMessages: Boolean(user.notifyOnlyMentions),
    }
    connectSocket()
  }

  // websocket
  let socket = null

  // pripojenie po prihlaseni
  function connectSocket() {
    if (socket) return
    let firstConnect = true
    socket = io('http://localhost:3333', {
      auth: { token: localStorage.getItem('token') },
    })
    socket.on('message:new', receiveMessage)
    socket.on('channels:changed', () => loadChannels())
    socket.on('user:status', receiveUserStatus)
    socket.on('typing', receiveTyping)
    socket.on('disconnect', () => {
      // bez spojenia nevieme, kto pise
      typingByChannel.value = {}
    })
    socket.on('connect', () => {
      // po vypadku spojenia si dotiahneme, co sme zmeskali
      if (!firstConnect && currentUser.value.status !== 'offline') refreshAll()
      firstConnect = false
    })
  }

  function disconnectSocket() {
    socket?.disconnect()
    socket = null
  }

  // systemova notifikacia prehliadaca - vypyta si povolenie
  function askNotificationPermission() {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {})
    }
  }

  // nova sprava od servera
  function receiveMessage(apiMessage) {
    if (messages.value.some((m) => m.id === apiMessage.id)) return

    const message = mapMessage(apiMessage)
    const isOwn = apiMessage.senderId === currentUser.value.id

    // offline pouzivatelovi spravy server neposiela
    if (!isOwn && currentUser.value.status === 'offline') return

    messages.value.push(message)

    // odoslana sprava => autor uz nepise
    clearTyping(message.channelId, apiMessage.senderId)

    // notifikacia iba ak sprava nie je v otvorenom kanali alebo je aplikacia na pozadi
    const channel = channels.value.find((c) => c.id === message.channelId)
    if (!isOwn && channel) notifyIncomingMessage(message, channel.name)
  }

  // iny pouzivatel zmenil stav (online / dnd / offline)
  function receiveUserStatus({ userId, nickName, status }) {
    // zmena z inej karty toho isteho pouzivatela
    if (userId === currentUser.value.id) {
      currentUser.value.status = status
      return
    }
    const key = nickName.toLowerCase()
    if (users.value[key]) users.value[key].status = status
  }

  const typingByChannel = ref({})

  // niekto v kanali pise
  function receiveTyping({ channelId, userId, nickName, text }) {
    if (!text) {
      clearTyping(channelId, userId)
      return
    }
    typingByChannel.value[channelId] = {
      ...typingByChannel.value[channelId],
      [userId]: { userId, nickName, text },
    }
  }

  function clearTyping(channelId, userId) {
    const channelTyping = typingByChannel.value[channelId]
    if (!channelTyping?.[userId]) return
    const rest = { ...channelTyping }
    delete rest[userId]
    typingByChannel.value[channelId] = rest
  }

  // kto prave pise v otvorenom kanali
  const activeTypingUsers = computed(() =>
    Object.values(typingByChannel.value[activeChannelId.value] ?? {}),
  )

  // live pisanie
  let draftChannelId = null
  let lastDraft = ''
  function updateDraft(text) {
    const channelId = activeChannelId.value
    // prepnutie kanala
    if (draftChannelId !== null && draftChannelId !== channelId && lastDraft) {
      socket?.emit('typing', { channelId: draftChannelId, text: '' })
      lastDraft = ''
    }
    draftChannelId = channelId
    if (!channelId || text === lastDraft) return
    lastDraft = text
    socket?.emit('typing', { channelId, text })
  }

  // error v odpovedi od backendu
  function apiError(error, fallback) {
    const errors = error.response?.data?.errors
    if (Array.isArray(errors) && errors.length) return errors.map((e) => e.message).join(' ')
    if (!error.response) return 'Server is not reachable. Is the backend running?'
    return fallback
  }

  async function login(identifier, password) {
    try {
      const { data } = await api.post('/auth/login', { identifier, password })
      askNotificationPermission() 
      localStorage.setItem('token', data.data.token)
      setUserFromApi(data.data.user)
      return null
    } catch (error) {
      return apiError(error, 'Invalid email, nickname or password')
    }
  }

  async function register(form) {
    try {
      const { data } = await api.post('/auth/signup', form)
      askNotificationPermission()
      localStorage.setItem('token', data.data.token)
      setUserFromApi(data.data.user)
      return null
    } catch (error) {
      return apiError(error, 'Registration failed')
    }
  }

  // po refreshi stranky nacitame usera podla ulozeneho tokenu
  async function fetchProfile() {
    try {
      const { data } = await api.get('/account/profile')
      setUserFromApi(data.data)
      return true
    } catch {
      localStorage.removeItem('token')
      currentUser.value = emptyUser()
      return false
    }
  }

  async function logout() {
    try {
      await api.post('/account/logout')
    } catch {
      // backend logout zlyhal
    }
    // odpojenie socketu
    disconnectSocket()
    localStorage.removeItem('token')
    currentUser.value = emptyUser()
    channels.value = []
    messages.value = []
    users.value = {}
    typingByChannel.value = {}
    activeChannelId.value = null
    draftChannelId = null
    lastDraft = ''
  }

  // pouzivatelia
  const users = ref({})

  function getUserId(nickName) {
    if (nickName.toLowerCase() === currentUser.value.nickName.toLowerCase()) {
      return currentUser.value.id
    }
    return users.value[nickName.toLowerCase()]?.id
  }

  function getUserStatus(nickName) {
    if (nickName.toLowerCase() === currentUser.value.nickName.toLowerCase()) {
      return currentUser.value.status
    }
    return users.value[nickName.toLowerCase()]?.status ?? 'offline'
  }

  function getUserAvatar(nickName) {
    if (nickName.toLowerCase() === currentUser.value.nickName.toLowerCase()) {
      return currentUser.value.avatarUrl
    }
    return users.value[nickName.toLowerCase()]?.avatarUrl ?? ''
  }

  // kanaly z backendu
  const channels = ref([])

  // spravy nacitane z backendu (pre vsetky otvorene kanaly)
  const messages = ref([])
  // ci ma kanal este starsie spravy na backende pre infinite scroll
  const hasMoreMessages = ref({})

  const activeChannelId = ref(null)
  const listOpen = ref(false)

  // priorita pozvanok
  const sortedChannels = computed(() => {
    const invited = channels.value.filter((c) => c.invited)
    const others = channels.value.filter((c) => !c.invited  )
    return [...invited, ...others]
  })

  const activeChannel = computed(() =>
    channels.value.find((c) => c.id === activeChannelId.value),
  )

  const activeMessages = computed(() =>
    messages.value.filter((m) => m.channelId === activeChannelId.value),
  )

  // prevedie kanal z backendu na frontend
  function mapChannel(channel) {
    for (const member of channel.members) {
      users.value[member.nickName.toLowerCase()] = member
    }
    return {
      id: channel.id,
      name: channel.name,
      type: channel.type,
      adminId: channel.adminId,
      invited: channel.invited,
      invitationId: channel.invitationId,
      members: channel.members.map((member) => member.nickName),
    }
  }

  function showError(error, fallback) {
    Notify.create({ type: 'negative', message: apiError(error, fallback) })
  }

  // nacita kanaly prihlaseneho pouzivatela
  async function loadChannels() {
    try {
      const { data } = await api.get('/channels')
      channels.value = data.data.map(mapChannel)
    } catch (error) {
      showError(error, 'Could not load channels')
      return
    }

    const stillExists = channels.value.some(
      (c) => c.id === activeChannelId.value && !c.invited,
    )
    if (!stillExists) {
      activeChannelId.value = channels.value.find((c) => !c.invited)?.id ?? null
    }
  }

  async function selectChannel(id) {
    const channel = channels.value.find((c) => c.id === id)
    if (!channel) return

    // klik na pozvanku = prijatie pozvanky
    if (channel.invited) {
      try {
        await api.post(`/invitations/${channel.invitationId}/accept`)
      } catch (error) {
        showError(error, 'Could not accept the invitation')
        return
      }
      activeChannelId.value = id
      await loadChannels()
      return
    }
    activeChannelId.value = id
  }

  // vrati null pri uspechu, inak text chyby
  async function createChannel(name, type) {
    try {
      const { data } = await api.post('/channels', { name: name.trim(), type })
      activeChannelId.value = data.data.id
      await loadChannels()
      return null
    } catch (error) {
      return apiError(error, 'Could not create the channel')
    }
  }

  // vrati null pri uspechu, inak text chyby
  async function joinPublicChannel(name) {
    try {
      const { data } = await api.post('/channels/join', { name: name.trim() })
      activeChannelId.value = data.data.id
      await loadChannels()
      return null
    } catch (error) {
      return apiError(error, 'Could not join the channel')
    }
  }

  // opustenie kanala alebo odmietnutie pozvanky
  async function leaveChannel(id) {
    const channel = channels.value.find((c) => c.id === id)
    if (!channel) return

    try {
      if (channel.invited) {
        await api.post(`/invitations/${channel.invitationId}/decline`)
      } else {
        await api.post(`/channels/${id}/leave`)
      }
    } catch (error) {
      showError(error, 'Could not leave the channel')
      return
    }
    await loadChannels()
  }

  async function deleteChannel(id) {
    try {
      await api.delete(`/channels/${id}`)
    } catch (error) {
      showError(error, 'Could not delete the channel')
      return
    }
    messages.value = messages.value.filter((message) => message.channelId !== id)
    await loadChannels()
  }

  async function removeChannelMember(id, member) {
    const userId = getUserId(member)
    if (!userId) return

    try {
      await api.delete(`/channels/${id}/members/${userId}`)
    } catch (error) {
      showError(error, 'Could not remove the member')
      return
    }
    await loadChannels()
  }

  async function openList() {
    const channel = activeChannel.value
    if (!channel) return

    try {
      const { data } = await api.get(`/channels/${channel.id}/members`)
      for (const member of data.data) {
        users.value[member.nickName.toLowerCase()] = member
      }
      channel.members = data.data.map((member) => member.nickName)
      listOpen.value = true
    } catch (error) {
      systemMessage(apiError(error, 'Could not load channel members'))
    }
  }

  // notifikacia o novej sprave
  // nezobrazi sa iba ked je aplikacia viditelna a pouzivatel je prave v tom kanali
  function notifyIncomingMessage(message, channelName) {
    const isWatchingChannel =
      AppVisibility.appVisible && message.channelId === activeChannelId.value
    if (isWatchingChannel) return

    const mentionsMe = message.recipientIds.includes(currentUser.value.id)
    if (
      currentUser.value.status === 'dnd' ||
      (currentUser.value.notifyOnlyDirectMessages && !mentionsMe)
    ) {
      return
    }

    // cast zo spravy + odosielatel
    const text =
      message.text.length > NOTIFICATION_TEXT_LENGTH
        ? `${message.text.slice(0, NOTIFICATION_TEXT_LENGTH)}…`
        : message.text
    const title = `${message.sender} in #${channelName}${mentionsMe ? ' (mentioned you)' : ''}`

    // systemova notifikacia
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const notification = new Notification(title, {
        body: text,
        tag: `channel-${message.channelId}`,
        renotify: true,
        icon: 'icons/favicon-128x128.png',
      })
      // klik na notifikaciu otvori kanal
      notification.onclick = () => {
        window.focus()
        selectChannel(message.channelId)
        notification.close()
      }
      return
    }

    // odlozenie notifikacie
    Notify.create({
      icon: 'chat',
      color: 'info',
      textColor: mentionsMe ? 'white' : 'dark',
      classes: mentionsMe ? 'chat-notification--mentioned' : '',
      message: `${message.sender}: ${text}`,
      caption: `#${channelName}`,
      timeout: 6000,
    })
  }

  // uprava profilu
  async function updateProfile(form) {
    try {
      const { data } = await api.patch('/account/profile', form)
      setUserFromApi(data.data)
      return null
    } catch (error) {
      return apiError(error, 'Could not save the profile')
    }
  }

  // notifikacie iba pre spravy adresovane mne
  async function setNotifyOnlyMentions(value) {
    const previous = currentUser.value.notifyOnlyDirectMessages
    currentUser.value.notifyOnlyDirectMessages = value
    if (value) askNotificationPermission()
    try {
      await api.patch('/account/settings', { notifyOnlyMentions: value })
    } catch (error) {
      currentUser.value.notifyOnlyDirectMessages = previous
      showError(error, 'Could not save notification settings')
    }
  }

    // znova nacita kanaly a spravy
  async function refreshAll() {
    messages.value = []
    hasMoreMessages.value = {}
    await loadChannels()
    if (activeChannelId.value) await loadMessages(activeChannelId.value)
  }

  // stav online / dnd / offline - ulozi sa na backende a uvidia ho ostatni
  async function setStatus(status) {
    // povodny stav si zapamatame pred volanim servera 
    const previous = currentUser.value.status
    if (status === previous) return
    try {
      await api.patch('/account/status', { status })
    } catch (error) {
      showError(error, 'Could not change status')
      return
    }
    currentUser.value.status = status

    if (status === 'offline') {
      // offline: nevidime, kto pise, a nase pisanie sa uz neukazuje
      typingByChannel.value = {}
      updateDraft('')
    }

    // po prepnuti z offline su kanaly automaticky aktualizovane
    if (previous === 'offline') await refreshAll()
  }

  // lokalne ID pre systemove spravy (ine ako tie v nasej databaze)
  let nextLocalId = 1

  function formatTime(isoDate) {
    return new Date(isoDate).toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' })
  }

  function formatDateTime(isoDate) {
    return new Date(isoDate).toLocaleString('sk-SK', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  function now() {
    return formatTime(new Date())
  }

  // prevedie spravu z backendu na frontend
  function mapMessage(message) {
    return {
      id: message.id,
      channelId: message.channelId,
      sender: message.sender,
      text: message.text,
      dateTime: formatDateTime(message.createdAt),
      recipientIds: message.recipientIds ?? [],
    }
  }

  // nacita poslednych 20 sprav kanala
  async function loadMessages(channelId) {
    try {
      const { data } = await api.get(`/channels/${channelId}/messages`)
      messages.value = [
        ...messages.value.filter((m) => m.channelId !== channelId),
        ...data.data.map(mapMessage),
      ]
      hasMoreMessages.value[channelId] = data.hasMore
    } catch (error) {
      showError(error, 'Could not load messages')
    }
  }

  // nacita 20 starsich sprav (infinite scroll), vrati ci su este dalsie
  async function loadOlderMessages(channelId) {
    if (!hasMoreMessages.value[channelId]) return false

    const oldest = messages.value.find(
      (m) => m.channelId === channelId && typeof m.id === 'number',
    )
    try {
      const { data } = await api.get(`/channels/${channelId}/messages`, {
        params: oldest ? { before: oldest.id } : {},
      })
      messages.value = [...data.data.map(mapMessage), ...messages.value]
      hasMoreMessages.value[channelId] = data.hasMore
      return data.hasMore
    } catch (error) {
      showError(error, 'Could not load older messages')
      return false
    }
  }

  async function sendMessage(text) {
    const channel = activeChannel.value
    if (!channel) return

    // offline - spravy sa neodosielaju
    if (currentUser.value.status === 'offline') {
      systemMessage('You are offline. Switch to online to send messages.')
      return
    }
    
    try {
      const { data } = await api.post(`/channels/${channel.id}/messages`, { text })
      //  ak sprava mohla prisla skor cez websocket ako odpoved - aby som nedostal 2x svoju správu
      if (!messages.value.some((m) => m.id === data.data.id)) {
        messages.value.push(mapMessage(data.data))
      }
    } catch (error) {
      systemMessage(apiError(error, 'Message could not be sent'))
    }
  }

  function systemMessage(text) {
    // bez otvoreneho kanala zobrazime spravu ako notifikaciu
    if (!activeChannel.value) {
      Notify.create({ message: text })
      return
    }
    messages.value.push({
      id: `local-${nextLocalId++}`,
      channelId: activeChannelId.value,
      sender: 'system',
      text,
      time: now(),
    })
  }

  // zavola backend pre prikaz; vrati data alebo null (chybu vypise do chatu)
  async function runCommand(request, fallback) {
    try {
      const { data } = await request()
      return data.data
    } catch (error) {
      systemMessage(apiError(error, fallback))
      return null
    }
  }

  // /join nazov [private]
  async function joinCommand(name, type) {
    const channel = await runCommand(
      () => api.post('/channels/join', { name, type }),
      'Could not join the channel',
    )
    if (!channel) return
    activeChannelId.value = channel.id
    await loadChannels()
  }

  // /invite nickName
  async function inviteCommand(nickName) {
    const channel = activeChannel.value
    const result = await runCommand(
      () => api.post(`/channels/${channel.id}/invitations`, { nickName }),
      'Could not invite the user',
    )
    if (result) systemMessage(`${result.invited} was invited to #${channel.name}.`)
  }

  // /revoke nickName (iba spravca sukromneho kanala)
  async function revokeCommand(nickName) {
    const channel = activeChannel.value
    if (channel.type !== 'private') {
      systemMessage('/revoke works only in private channels. Use /kick in public channels.')
      return
    }
    const userId = getUserId(nickName)
    if (!userId || !channel.members.some((m) => m.toLowerCase() === nickName.toLowerCase())) {
      systemMessage(`${nickName} is not a member of this channel.`)
      return
    }
    const result = await runCommand(
      () => api.delete(`/channels/${channel.id}/members/${userId}`),
      'Could not remove the user',
    )
    if (!result) return
    await loadChannels()
    systemMessage(`${nickName} was removed from #${channel.name}.`)
  }

  // /kick nickName
  async function kickCommand(nickName) {
    const channel = activeChannel.value
    const result = await runCommand(
      () => api.post(`/channels/${channel.id}/kick`, { nickName }),
      'Could not kick the user',
    )
    if (!result) return
    if (result.status === 'voted') {
      systemMessage(`Kick vote added for ${result.nickName} (${result.votes}/3).`)
      return
    }
    await loadChannels()
    systemMessage(`${result.nickName} was permanently banned from #${channel.name}.`)
  }

  // /quit (spravca zrusi kanal)
  async function quitCommand() {
    const channel = activeChannel.value
    if (channel.adminId !== currentUser.value.id) {
      systemMessage('Only the channel admin can close the channel.')
      return
    }
    await deleteChannel(channel.id)
    Notify.create({ message: `Channel #${channel.name} was closed.` })
  }

  // /cancel (opustenie kanala, ak je spravca, kanal zanika)
  async function cancelCommand() {
    const channel = activeChannel.value
    await leaveChannel(channel.id)
    Notify.create({
      message:
        channel.adminId === currentUser.value.id
          ? `You left #${channel.name}. As the admin, the channel was closed.`
          : `You left #${channel.name}.`,
    })
  }

  function handleInput(raw) {
    const text = raw.trim()
    if (!text) return

    // obycajna sprava
    if (!text.startsWith('/')) {
      sendMessage(text)
      return
    }

    // rozdelenie prikazu na nazov a argumenty: "/kick peter" => ['/kick', 'peter']
    const [command, ...args] = text.split(/\s+/)
    const name = command.toLowerCase()

    if (name === '/join') {
      const [channelName, type = 'public'] = args
      if (!channelName || args.length > 2 || !['public', 'private'].includes(type.toLowerCase())) {
        systemMessage('Usage: /join channelName [private]')
        return
      }
      joinCommand(channelName, type.toLowerCase())
      return
    }

    // ostatne prikazy potrebuju otvoreny kanal
    if (!activeChannel.value) {
      systemMessage('Open a channel first.')
      return
    }

    // prikazy s jednym argumentom nickName
    const nickCommands = {
      '/invite': inviteCommand,
      '/revoke': revokeCommand,
      '/kick': kickCommand,
    }
    if (nickCommands[name]) {
      if (args.length !== 1) {
        systemMessage(`Usage: ${name} nickName`)
        return
      }
      nickCommands[name](args[0].replace(/^@/, ''))
      return
    }

    // prikazy bez argumentov
    const simpleCommands = {
      '/list': openList,
      '/quit': quitCommand,
      '/cancel': cancelCommand,
    }
    if (simpleCommands[name]) {
      simpleCommands[name]()
      return
    }

    systemMessage(`Unknown command: ${command}`)
  }

  return {
    currentUser,
    users,
    getUserStatus,
    getUserId,
    getUserAvatar,
    setStatus,
    channels,
    messages,
    activeChannelId,
    listOpen,
    activeTypingUsers,
    updateDraft,
    sortedChannels,
    activeChannel,
    activeMessages,
    loadChannels,
    selectChannel,
    loadMessages,
    loadOlderMessages,
    createChannel,
    joinPublicChannel,
    leaveChannel,
    deleteChannel,
    removeChannelMember,
    openList,
    isLoggedIn,
    login,
    register,
    fetchProfile,
    logout,
    handleInput,
    sendMessage,
    systemMessage,
    setNotifyOnlyMentions,
    updateProfile,
  }
})