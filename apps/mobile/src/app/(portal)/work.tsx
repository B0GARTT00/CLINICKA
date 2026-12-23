import { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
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
  timeLabel,
} from '../../components/ui';
import {
  isPatient,
  roleLabel,
  type Appointment,
  type Certificate,
  type Clearance,
  type DentalDashboard,
  type PatientName,
  type Requirement,
  type Submission,
  type UserList,
  type Visit,
} from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useResource } from '../../lib/useResource';

const clearancePurposes = [
  ['COLLEGE', 'College / enrollment'],
  ['OJT', 'Internship'],
  ['EMPLOYMENT', 'Employment'],
  ['BOARD_EXAM', 'Board examination'],
  ['OTHERS', 'Other purpose'],
] as const;

function PatientWork() {
  const { request } = useAuth();
  const requirements = useResource<Requirement[]>('/requirements');
  const submissions = useResource<Submission[]>('/evidence/submissions');
  const clearances = useResource<Clearance[]>('/clearances/mine');
  const certificates = useResource<Certificate[]>('/certificates/mine');
  const [purpose, setPurpose] = useState<string>('COLLEGE');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const active = clearances.data?.find((item) =>
    ['PENDING', 'INCOMPLETE', 'FOR_REVIEW'].includes(item.status),
  );
  const refresh = () => {
    void requirements.refresh();
    void submissions.refresh();
    void clearances.refresh();
    void certificates.refresh();
  };
  async function startClearance() {
    setBusy(true);
    setError(null);
    setFeedback('');
    try {
      await request('/clearances/request', { method: 'POST', body: { type: purpose } });
      setFeedback('Clearance application created. Add any required evidence before submitting.');
      await clearances.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to start the application.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen
      refreshing={
        requirements.loading || submissions.loading || clearances.loading || certificates.loading
      }
      onRefresh={refresh}
    >
      <Heading
        eyebrow="Patient portal"
        title="Health records"
        description="Review your requirements, clearance requests, and issued certificates."
      />
      <Card title="Health requirements">
        <State
          loading={requirements.loading && !requirements.data}
          error={requirements.error ?? submissions.error}
          retry={() => {
            void requirements.refresh();
            void submissions.refresh();
          }}
          empty={
            requirements.data?.length === 0 ? 'No requirements have been assigned.' : undefined
          }
        />
        {requirements.data?.map((item) => {
          const submission = submissions.data?.find((entry) => entry.requirement.id === item.id);
          return (
            <Row
              key={item.id}
              title={item.name}
              detail={[
                item.description,
                item.deadline ? `Due ${dateLabel(item.deadline)}` : undefined,
              ]
                .filter(Boolean)
                .join('\n')}
              status={submission?.status ?? 'NOT_SUBMITTED'}
            >
              {submission?.notes && (
                <Text style={styles.body}>Review note: {submission.notes}</Text>
              )}
            </Row>
          );
        })}
      </Card>
      <Card title="Medical clearance" description="Start a request and track its review status.">
        <State
          loading={clearances.loading && !clearances.data}
          error={clearances.error}
          retry={() => void clearances.refresh()}
        />
        {clearances.data?.map((item) => (
          <Row
            key={item.id}
            title={item.type.replaceAll('_', ' ')}
            detail={item.academicYear?.label}
            status={item.status}
          >
            {item.remarks && <Text style={styles.body}>{item.remarks}</Text>}
          </Row>
        ))}
        {clearances.data && !active && (
          <>
            <Text style={styles.label}>Choose a purpose</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {clearancePurposes.map(([value, label]) => (
                <Pressable
                  key={value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: purpose === value }}
                  onPress={() => setPurpose(value)}
                  style={{
                    padding: 10,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: purpose === value ? colors.primary : colors.border,
                    backgroundColor: purpose === value ? colors.mint : '#fff',
                  }}
                >
                  <Text style={{ color: colors.ink, fontWeight: '600' }}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <Button label="Start application" busy={busy} onPress={() => void startClearance()} />
          </>
        )}
        {feedback && (
          <Text accessibilityRole="alert" style={{ color: colors.primary }}>
            {feedback}
          </Text>
        )}
        {error && <State error={error} />}
      </Card>
      <Card title="My certificates">
        <State
          loading={certificates.loading && !certificates.data}
          error={certificates.error}
          retry={() => void certificates.refresh()}
          empty={
            certificates.data?.length === 0
              ? 'No certificates have been sent to your account.'
              : undefined
          }
        />
        {certificates.data?.map((item) => (
          <Row
            key={item.id}
            title={item.purpose}
            detail={`${item.certificateNumber} · ${dateLabel(item.issuedAt)}`}
            status={item.status ?? 'ACTIVE'}
          >
            <Button
              label={selected === item.id ? 'Hide details' : 'View details'}
              secondary
              onPress={() => setSelected(selected === item.id ? null : item.id)}
            />
            {selected === item.id && (
              <View style={{ gap: 5 }}>
                <Text style={styles.body}>Type: {item.type.replaceAll('_', ' ')}</Text>
                {item.validUntil && (
                  <Text style={styles.body}>Valid until: {dateLabel(item.validUntil)}</Text>
                )}
                {item.fitnessStatus && (
                  <Text style={styles.body}>Fitness: {item.fitnessStatus}</Text>
                )}
                {item.findings && <Text style={styles.body}>Findings: {item.findings}</Text>}
                {item.recommendations && (
                  <Text style={styles.body}>Recommendations: {item.recommendations}</Text>
                )}
                {item.issuedBy && (
                  <Text style={styles.body}>Issued by {item.issuedBy.displayName}</Text>
                )}
              </View>
            )}
          </Row>
        ))}
      </Card>
    </Screen>
  );
}

function ClinicalWork() {
  const { request, session } = useAuth();
  const appointments = useResource<Appointment[]>('/appointments/today');
  const visits = useResource<Visit[]>('/clinic-visits/active');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const patients = useResource<PatientName[]>(
    query ? `/patients?search=${encodeURIComponent(query)}&limit=15` : null,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const manage = session?.user.roles.some((role) =>
    ['CLINIC_NURSE', 'CLINIC_STAFF'].includes(role),
  );
  const refresh = () => {
    void appointments.refresh();
    void visits.refresh();
    if (query) void patients.refresh();
  };
  async function change(item: Appointment, kind: 'APPROVED' | 'CONFIRMED' | 'visit') {
    setBusy(item.id);
    setError(null);
    setFeedback('');
    try {
      if (kind === 'visit') {
        await request<{ visit: Visit }>(`/appointments/${item.id}/visit`, { method: 'POST' });
        setFeedback(
          `Check-in recorded for ${item.patient.firstName} ${item.patient.lastName}. The linked visit is available below.`,
        );
      } else {
        await request(`/appointments/${item.id}/status`, {
          method: 'PATCH',
          body: { status: kind },
        });
        setFeedback(`Appointment ${kind.toLowerCase()}.`);
      }
      await Promise.all([appointments.refresh(), visits.refresh()]);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to update the appointment.');
    } finally {
      setBusy(null);
    }
  }
  return (
    <Screen refreshing={appointments.loading || visits.loading} onRefresh={refresh}>
      <Heading
        eyebrow="Clinic workspace"
        title="Today's clinic work"
        description="Review appointments, record arrivals and see active visit records."
      />
      <Card title="Quick patient search">
        <TextInput
          accessibilityLabel="Patient search"
          style={styles.input}
          value={search}
          onChangeText={setSearch}
          placeholder="Name or patient number"
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          onSubmitEditing={() => setQuery(search.trim())}
        />
        <Button
          label="Find patient"
          secondary
          disabled={!search.trim()}
          onPress={() => {
            const next = search.trim();
            if (next === query) void patients.refresh();
            else setQuery(next);
          }}
        />
        <State
          loading={Boolean(query && patients.loading)}
          error={patients.error}
          retry={() => void patients.refresh()}
          empty={query && patients.data?.length === 0 ? 'No matching patients.' : undefined}
        />
        {patients.data?.map((item) => (
          <Row
            key={item.id}
            title={`${item.firstName} ${item.lastName}`}
            detail={item.patientNumber}
          />
        ))}
      </Card>
      <Card title="Today's appointments">
        <State
          loading={appointments.loading && !appointments.data}
          error={appointments.error}
          retry={() => void appointments.refresh()}
          empty={appointments.data?.length === 0 ? 'No appointments today.' : undefined}
        />
        {error && <State error={error} />}
        {feedback && (
          <Text style={{ color: colors.primary, lineHeight: 21 }} accessibilityRole="alert">
            {feedback}
          </Text>
        )}
        {appointments.data?.map((item) => (
          <Row
            key={item.id}
            title={`${item.patient.firstName} ${item.patient.lastName}`}
            detail={`${timeLabel(item.scheduledAt)} · ${item.purpose}${item.assignedTo?.displayName ? `\n${item.assignedTo.displayName}` : ''}`}
            status={item.status}
          >
            {manage && item.status === 'PENDING' && (
              <Button
                label="Approve appointment"
                secondary
                busy={busy === item.id}
                disabled={Boolean(busy)}
                onPress={() => void change(item, 'APPROVED')}
              />
            )}
            {manage && item.status === 'APPROVED' && (
              <Button
                label="Confirm appointment"
                secondary
                busy={busy === item.id}
                disabled={Boolean(busy)}
                onPress={() => void change(item, 'CONFIRMED')}
              />
            )}
            {['APPROVED', 'CONFIRMED'].includes(item.status) && (
              <Button
                label="Check in and create visit"
                busy={busy === item.id}
                disabled={Boolean(busy)}
                onPress={() =>
                  Alert.alert(
                    'Confirm patient arrival',
                    `Check in ${item.patient.firstName} ${item.patient.lastName}?`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Check in', onPress: () => void change(item, 'visit') },
                    ],
                  )
                }
              />
            )}
            {item.visits?.[0] && (
              <Text style={styles.body}>
                Linked visit: {item.visits[0].status.replaceAll('_', ' ')}
              </Text>
            )}
          </Row>
        ))}
      </Card>
      <Card title="Active clinic visits">
        <State
          loading={visits.loading && !visits.data}
          error={visits.error}
          retry={() => void visits.refresh()}
          empty={visits.data?.length === 0 ? 'No active visits.' : undefined}
        />
        {visits.data?.map((item) => (
          <Row
            key={item.id}
            title={
              item.patient ? `${item.patient.firstName} ${item.patient.lastName}` : 'Clinic visit'
            }
            detail={`${item.chiefComplaint ?? 'No complaint recorded'} · ${dateLabel(item.visitDate)}`}
            status={item.status}
          />
        ))}
      </Card>
    </Screen>
  );
}

function DentalWork() {
  const data = useResource<DentalDashboard>('/dental-records/dashboard');
  return (
    <Screen refreshing={data.loading} onRefresh={() => void data.refresh()}>
      <Heading
        eyebrow="Dental workspace"
        title="Dental clinic work"
        description="View your appointments, recorded examinations, certificates and follow-ups."
      />
      <State
        loading={data.loading && !data.data}
        error={data.error}
        retry={() => void data.refresh()}
      />
      <Card title="Appointments">
        {data.data?.appointments.map((item) => (
          <Row
            key={item.id}
            title={`${item.patient.firstName} ${item.patient.lastName}`}
            detail={`${timeLabel(item.scheduledAt)} · ${item.purpose}`}
            status={item.status}
          />
        ))}
        {data.data?.appointments.length === 0 && <State empty="No dental appointments today." />}
      </Card>
      <Card title="Dental findings">
        {data.data?.records.map((item) => (
          <Row
            key={item.id}
            title={`${item.patient.firstName} ${item.patient.lastName}`}
            detail={`${dateLabel(item.examinedAt)} · ${item.oralCondition ?? 'No findings recorded'} ${item.recommendation?.replaceAll('_', ' ') ?? ''}`}
          />
        ))}
        {data.data?.records.length === 0 && <State empty="No dental records." />}
      </Card>
      <Card title="Follow-ups">
        {data.data?.followUps.map((item) => (
          <Row
            key={`${item.kind}-${item.id}`}
            title={`${item.patient.firstName} ${item.patient.lastName}`}
            detail={`${item.kind} · ${item.dueAt ? dateLabel(item.dueAt) : 'Follow-up date not set'}`}
          />
        ))}
        {data.data?.followUps.length === 0 && <State empty="No pending follow-ups." />}
      </Card>
      <Card title="Dental certificates">
        {data.data?.certificates.map((item) => (
          <Row
            key={item.id}
            title={item.purpose}
            detail={`${item.patient?.firstName ?? ''} ${item.patient?.lastName ?? ''} · ${dateLabel(item.issuedAt)}`}
          />
        ))}
        {data.data?.certificates.length === 0 && <State empty="No dental certificates." />}
      </Card>
    </Screen>
  );
}

function AdminWork() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const users = useResource<UserList>(
    `/users?page=${page}&limit=15&search=${encodeURIComponent(query)}`,
  );
  function submit() {
    setPage(1);
    setQuery(search.trim());
  }
  return (
    <Screen refreshing={users.loading} onRefresh={() => void users.refresh()}>
      <Heading
        eyebrow="Administration"
        title="User directory"
        description="Search accounts and review their roles and activation status."
      />
      <Card>
        <TextInput
          style={styles.input}
          accessibilityLabel="Search user accounts"
          placeholder="Name or email"
          placeholderTextColor={colors.muted}
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={submit}
        />
        <Button label="Search accounts" onPress={submit} secondary />
        <State
          loading={users.loading && !users.data}
          error={users.error}
          retry={() => void users.refresh()}
          empty={users.data?.data.length === 0 ? 'No matching accounts.' : undefined}
        />
        {users.data?.data.map((item) => (
          <Row
            key={item.id}
            title={item.displayName}
            detail={`${item.email}\n${item.roles.map((role) => roleLabel(role.name)).join(', ')}`}
            status={item.status}
          />
        ))}
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Button
            label="Previous"
            secondary
            disabled={page === 1}
            onPress={() => setPage(page - 1)}
          />
          <Text style={styles.body}>
            Page {page} of {users.data?.meta.totalPages || 1}
          </Text>
          <Button
            label="Next"
            secondary
            disabled={page >= (users.data?.meta.totalPages ?? 1)}
            onPress={() => setPage(page + 1)}
          />
        </View>
      </Card>
    </Screen>
  );
}

export default function Work() {
  const user = useAuth().session!.user;
  if (isPatient(user)) return <PatientWork />;
  if (user.roles.includes('DENTIST')) return <DentalWork />;
  if (user.roles.includes('ADMINISTRATOR')) return <AdminWork />;
  return <ClinicalWork />;
}
