import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import {
  Button,
  Card,
  colors,
  dateLabel,
  Heading,
  Row,
  Screen,
  State,
  styles,
} from '../../components/ui';
import { type Notice, type Notification, type PatientName } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useResource } from '../../lib/useResource';

type Conversation = {
  id: string;
  subject: string;
  status: string;
  repliesEnabled: boolean;
  patient?: PatientName;
  updatedAt: string;
  messages: {
    id: string;
    content: string;
    createdAt: string;
    allowReply: boolean;
    sender: { displayName: string };
    attachments?: { id: string; document: { filename: string } }[];
  }[];
};

export default function Inbox() {
  const { request, session } = useAuth();
  const notifications = useResource<Notification[]>('/notifications');
  const notices = useResource<Notice[]>('/announcements');
  const conversations = useResource<Conversation[]>(
    session?.user.roles.includes('ADMINISTRATOR') ? null : '/conversations',
  );
  const [open, setOpen] = useState<string | null>(null);
  const thread = useResource<Conversation>(open ? `/conversations/${open}` : null);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refresh = () => {
    void notifications.refresh();
    void notices.refresh();
    void conversations.refresh();
    if (open) void thread.refresh();
  };
  async function act(path: string, method = 'POST', body?: unknown) {
    setBusy(true);
    setError(null);
    try {
      await request(path, { method, body });
      refresh();
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to update your inbox.');
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function openThread(item: Conversation) {
    setOpen(open === item.id ? null : item.id);
    setReply('');
    if (open !== item.id) await act(`/conversations/${item.id}/read`);
  }
  return (
    <Screen
      refreshing={notifications.loading || notices.loading || conversations.loading}
      onRefresh={refresh}
    >
      <Heading
        eyebrow="Communication"
        title="Inbox"
        description="Clinic notices, account notifications, and private conversations."
      />
      {error && <State error={error} />}
      <Card
        title="Notifications"
        description={
          notifications.data
            ? `${notifications.data.filter((item) => item.status === 'UNREAD').length} unread`
            : undefined
        }
      >
        <State
          loading={notifications.loading && !notifications.data}
          error={notifications.error}
          retry={() => void notifications.refresh()}
          empty={notifications.data?.length === 0 ? 'You have no notifications.' : undefined}
        />
        {notifications.data?.some((item) => item.status === 'UNREAD') && (
          <Button
            label="Mark all as read"
            secondary
            disabled={busy}
            onPress={() => void act('/notifications/read-all')}
          />
        )}
        {notifications.data?.map((item) => (
          <Row
            key={item.id}
            title={item.title}
            detail={`${item.body}\n${dateLabel(item.createdAt)}`}
            status={item.status}
          >
            {item.status === 'UNREAD' && (
              <Button
                label="Mark as read"
                secondary
                disabled={busy}
                onPress={() => void act(`/notifications/${item.id}/read`)}
              />
            )}
          </Row>
        ))}
      </Card>
      <Card title="Announcements">
        <State
          loading={notices.loading && !notices.data}
          error={notices.error}
          retry={() => void notices.refresh()}
          empty={notices.data?.length === 0 ? 'No current announcements.' : undefined}
        />
        {notices.data?.map((item) => (
          <Row
            key={item.id}
            title={item.title}
            detail={`${item.body}${item.publishedAt ? `\n${dateLabel(item.publishedAt)}` : ''}`}
            status={item.read ? 'READ' : 'UNREAD'}
          >
            <Button
              label={item.read ? 'Mark unread' : 'Mark read'}
              secondary
              disabled={busy}
              onPress={() =>
                void act(`/announcements/${item.id}/read`, 'PATCH', { read: !item.read })
              }
            />
          </Row>
        ))}
      </Card>
      {!session?.user.roles.includes('ADMINISTRATOR') && (
        <Card title="Private clinic conversations">
          <State
            loading={conversations.loading && !conversations.data}
            error={conversations.error}
            retry={() => void conversations.refresh()}
            empty={conversations.data?.length === 0 ? 'No clinic conversations yet.' : undefined}
          />
          {conversations.data?.map((item) => (
            <Row
              key={item.id}
              title={item.subject}
              detail={dateLabel(item.updatedAt)}
              status={item.status}
            >
              <Button
                label={open === item.id ? 'Close conversation' : 'Open conversation'}
                secondary
                disabled={busy}
                onPress={() => void openThread(item)}
              />
              {open === item.id && (
                <View style={{ gap: 10 }}>
                  <State
                    loading={thread.loading && !thread.data}
                    error={thread.error}
                    retry={() => void thread.refresh()}
                  />
                  {thread.data?.id === item.id && (
                    <>
                      {thread.data.messages.map((message) => (
                        <View
                          key={message.id}
                          style={{
                            backgroundColor: colors.background,
                            padding: 12,
                            borderRadius: 12,
                            gap: 5,
                          }}
                        >
                          <Text style={styles.rowTitle}>{message.sender.displayName}</Text>
                          <Text style={{ color: colors.text, lineHeight: 21 }}>
                            {message.content}
                          </Text>
                          <Text style={styles.body}>{dateLabel(message.createdAt)}</Text>
                          {message.attachments?.map((attachment) => (
                            <Text key={attachment.id} style={styles.body}>
                              Attachment: {attachment.document.filename}
                            </Text>
                          ))}
                        </View>
                      ))}
                      {thread.data.status === 'OPEN' && thread.data.repliesEnabled && (
                        <>
                          <TextInput
                            style={[styles.input, { minHeight: 78, textAlignVertical: 'top' }]}
                            accessibilityLabel="Reply"
                            placeholder="Write a reply"
                            placeholderTextColor={colors.muted}
                            value={reply}
                            onChangeText={setReply}
                            multiline
                            maxLength={4000}
                          />
                          <Button
                            label="Send reply"
                            busy={busy}
                            disabled={!reply.trim()}
                            onPress={async () => {
                              if (
                                await act(`/conversations/${item.id}/messages`, 'POST', {
                                  content: reply.trim(),
                                })
                              )
                                setReply('');
                            }}
                          />
                        </>
                      )}
                    </>
                  )}
                </View>
              )}
            </Row>
          ))}
        </Card>
      )}
    </Screen>
  );
}
