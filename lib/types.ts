export interface LokuFriend {
  id: string
  display_name: string
  picture_url: string | null
  status: string
  last_message_at: string | null
  unread_count: number
  last_message_preview: string | null
  last_message_direction: string | null
  created_at: string
  updated_at: string
}

export interface InboxMessage {
  id: string
  friend_id: string
  message: string
  direction: 'inbound' | 'outbound'
  status: 'pending' | 'replied' | 'auto_replied'
  received_at: string
  created_at: string
}

export interface MessagePair {
  id: string
  friend_id: string
  question: string
  reply: string
  confidence_score: number | null
  auto_replied: boolean
  created_at: string
}

export interface PendingSend {
  id: string
  friend_id: string
  message: string
  status: 'pending' | 'sent' | 'failed'
  inbox_id: string | null
  created_at: string
}

export interface FriendInsight {
  id: string
  friend_id: string
  summary: string | null
  next_step: string | null
  caution: string | null
  tags: string[]
  status: 'pending' | 'generating' | 'done' | 'failed'
  generated_at: string | null
  created_at: string
}
