import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import {
  Button,
  Card,
  colors,
  dateLabel,
  Heading,
  Logo,
  Metric,
  Row,
  Screen,
  State,
  timeLabel,
} from '../../components/ui';
import {
  isPatient,
  roleLabel,
  type Appointment,
  type Clearance,
  type DentalDashboard,
  type Medicine,
  type Notification,
  type Requirement,
  type Submission,
  type UserList,
  type Visit,
} from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useResource } from '../../lib/useResource';

function Welcome() {
  const user = useAuth().session!.user;
  return (
    <>
      <Logo small />
      <View style={{ padding: 22, backgroundColor: colors.ink, borderRadius: 22, gap: 10 }}>
        <Text style={{ color: '#C7DFD5', fontWeight: '700', fontSize: 12, letterSpacing: 1.1 }}>
          {user.roles.map(roleLabel).join(' · ').toUpperCase()}
        </Text>
        <Text style={{ color: '#fff', fontSize: 29, fontWeight: '800', lineHeight: 35 }}>
          Hello, {user.displayName.split(' ')[0]}.
        </Text>
        <Text style={{ color: '#D7E9DF', fontSize: 14, lineHeight: 21 }}>
          {isPatient(user)
            ? 'Stay up to date with your clinic requirements and health records.'
            : 'Your clinic activity and priorities for today.'}
        </Text>
        <Text style={{ color: '#C7DFD5', fontSize: 12 }}>
          {dateLabel(new Date().toISOString())}
        </Text>
      </View>
    </>
  );
}

function PatientHome() {
  const router = useRouter();
  const requirements = useResource<Requirement[]>('/requirements');
  const submissions = useResource<Submission[]>('/evidence/submissions');
  const clearances = useResource<Clearance[]>('/clearances/mine');
  const notifications = useResource<Notification[]>('/notifications');
  const loading =
    requirements.loading || submissions.loading || clearances.loading || notifications.loading;
  const retry = () => {
    void requirements.refresh();
    void submissions.refresh();
    void clearances.refresh();
    void notifications.refresh();
  };
  const verified = new Set(
    submissions.data
      ?.filter((item) => item.status === 'VERIFIED')
      .map((item) => item.requirement.id),
  );
  const incomplete = requirements.data?.filter((item) => !verified.has(item.id));
  return (
    <Screen refreshing={loading} onRefresh={retry}>
      <Welcome />
      <Heading title="Your health overview" />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Metric label="Requirements to complete" value={incomplete?.length ?? '–'} icon="work" />
        <Metric
          label="Unread notifications"
          value={notifications.data?.filter((item) => item.status === 'UNREAD').length ?? '–'}
          icon="inbox"
        />
      </View>
      <State
        loading={loading && !requirements.data}
        error={requirements.error ?? submissions.error ?? clearances.error ?? notifications.error}
        retry={retry}
      />
      <Card
        title="Health requirements"
        description="Track the clinic documents and evidence assigned to your account."
      >
        {incomplete?.slice(0, 3).map((item) => (
          <Row
            key={item.id}
            title={item.name}
            detail={item.deadline ? `Due ${dateLabel(item.deadline)}` : 'No deadline set'}
            status={
              submissions.data?.find((submission) => submission.requirement.id === item.id)
                ?.status ?? 'NOT_SUBMITTED'
            }
          />
        ))}
        {requirements.data && !incomplete?.length && (
          <State empty="You have no outstanding requirements." />
        )}
        <Button label="View health requirements" onPress={() => router.push('/work')} />
      </Card>
      <Card title="Clearance status">
        {clearances.data?.slice(0, 2).map((item) => (
          <Row
            key={item.id}
            title={item.type.replaceAll('_', ' ')}
            detail={item.academicYear?.label}
            status={item.status}
          />
        ))}
        {clearances.data?.length === 0 && <State empty="No clearance requests yet." />}
        <Button label="View health records" secondary onPress={() => router.push('/work')} />
      </Card>
    </Screen>
  );
}

function ClinicalHome() {
  const router = useRouter();
  const user = useAuth().session!.user;
  const appointments = useResource<Appointment[]>('/appointments/today');
  const visits = useResource<Visit[]>('/clinic-visits/active');
  const clearances = useResource<Clearance[]>('/clearances');
  const medicines = useResource<Medicine[]>(
    user.roles.some((role) => role === 'CLINIC_NURSE' || role === 'CLINIC_STAFF')
      ? '/inventory/medicines'
      : null,
  );
  const retry = () => {
    void appointments.refresh();
    void visits.refresh();
    void clearances.refresh();
    void medicines.refresh();
  };
  return (
    <Screen
      onRefresh={retry}
      refreshing={appointments.loading || visits.loading || clearances.loading || medicines.loading}
    >
      <Welcome />
      <Heading title="Today at the clinic" />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Metric
          label="Today's appointments"
          value={appointments.data?.length ?? '–'}
          icon="calendar"
        />
        <Metric label="Active visits" value={visits.data?.length ?? '–'} icon="heart" />
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Metric
          label="Pending clearances"
          value={
            clearances.data?.filter((item) => ['PENDING', 'FOR_REVIEW'].includes(item.status))
              .length ?? '–'
          }
          icon="work"
        />
        {medicines.data && (
          <Metric
            label="Low or out of stock"
            value={
              medicines.data.filter((item) =>
                ['LOW_STOCK', 'OUT_OF_STOCK'].includes(item.stockState),
              ).length
            }
            icon="shield"
          />
        )}
      </View>
      <State
        loading={appointments.loading && !appointments.data}
        error={appointments.error ?? visits.error ?? clearances.error ?? medicines.error}
        retry={retry}
      />
      <Card title="Today's appointments">
        {appointments.data?.slice(0, 4).map((item) => (
          <Row
            key={item.id}
            title={`${item.patient.firstName} ${item.patient.lastName}`}
            detail={`${timeLabel(item.scheduledAt)} · ${item.purpose}`}
            status={item.status}
          />
        ))}
        {appointments.data?.length === 0 && <State empty="No appointments scheduled today." />}
        <Button label="Open clinic work" onPress={() => router.push('/work')} />
      </Card>
      {medicines.data?.some((item) => ['LOW_STOCK', 'OUT_OF_STOCK'].includes(item.stockState)) && (
        <Card title="Stock alerts">
          {medicines.data
            .filter((item) => ['LOW_STOCK', 'OUT_OF_STOCK'].includes(item.stockState))
            .slice(0, 4)
            .map((item) => (
              <Row
                key={item.id}
                title={item.name}
                detail={`${item.stock} available · reorder at ${item.reorderLevel}`}
                status={item.stockState}
              />
            ))}
        </Card>
      )}
    </Screen>
  );
}

function DentistHome() {
  const router = useRouter();
  const dashboard = useResource<DentalDashboard>('/dental-records/dashboard');
  return (
    <Screen refreshing={dashboard.loading} onRefresh={() => void dashboard.refresh()}>
      <Welcome />
      <Heading title="Dental overview" />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Metric
          label="Dental appointments"
          value={dashboard.data?.appointments.length ?? '–'}
          icon="calendar"
        />
        <Metric
          label="Patient follow-ups"
          value={dashboard.data?.followUps.length ?? '–'}
          icon="work"
        />
      </View>
      <State
        loading={dashboard.loading && !dashboard.data}
        error={dashboard.error}
        retry={() => void dashboard.refresh()}
      />
      <Card title="Upcoming dental care">
        {dashboard.data?.appointments.slice(0, 4).map((item) => (
          <Row
            key={item.id}
            title={`${item.patient.firstName} ${item.patient.lastName}`}
            detail={`${timeLabel(item.scheduledAt)} · ${item.purpose}`}
            status={item.status}
          />
        ))}
        {dashboard.data?.appointments.length === 0 && (
          <State empty="No dental appointments today." />
        )}
        <Button label="View dental work" onPress={() => router.push('/work')} />
      </Card>
    </Screen>
  );
}

function AdminHome() {
  const router = useRouter();
  const users = useResource<UserList>('/users?page=1&limit=5');
  const notifications = useResource<Notification[]>('/notifications');
  return (
    <Screen
      refreshing={users.loading || notifications.loading}
      onRefresh={() => {
        void users.refresh();
        void notifications.refresh();
      }}
    >
      <Welcome />
      <Heading title="Administration" />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Metric label="System accounts" value={users.data?.meta.total ?? '–'} icon="profile" />
        <Metric
          label="Unread notifications"
          value={notifications.data?.filter((item) => item.status === 'UNREAD').length ?? '–'}
          icon="inbox"
        />
      </View>
      <State
        loading={users.loading && !users.data}
        error={users.error ?? notifications.error}
        retry={() => {
          void users.refresh();
          void notifications.refresh();
        }}
      />
      <Card title="Recent accounts">
        {users.data?.data.map((user) => (
          <Row
            key={user.id}
            title={user.displayName}
            detail={user.roles.map((role) => roleLabel(role.name)).join(', ')}
            status={user.status}
          />
        ))}
        <Button label="Find an account" onPress={() => router.push('/work')} />
      </Card>
    </Screen>
  );
}

export default function Home() {
  const user = useAuth().session!.user;
  if (isPatient(user)) return <PatientHome />;
  if (user.roles.includes('DENTIST')) return <DentistHome />;
  if (user.roles.includes('ADMINISTRATOR')) return <AdminHome />;
  return <ClinicalHome />;
}
