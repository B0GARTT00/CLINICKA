import { Alert, Text, View } from 'react-native';
import {
  Button,
  Card,
  colors,
  dateLabel,
  Heading,
  Icon,
  Row,
  Screen,
  State,
  styles,
} from '../../components/ui';
import { isPatient, roleLabel, type PatientProfile } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useResource } from '../../lib/useResource';

export default function Profile() {
  const { session, signOut } = useAuth();
  const user = session!.user;
  const patient = isPatient(user);
  const profile = useResource<PatientProfile>(patient ? '/patients/me' : null);
  const initials = user.displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('');
  return (
    <Screen
      refreshing={profile.loading}
      onRefresh={patient ? () => void profile.refresh() : undefined}
    >
      <Heading eyebrow="My account" title="Profile" />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 15 }}>
          <View
            style={{
              backgroundColor: colors.mint,
              borderRadius: 24,
              width: 70,
              height: 70,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 26, fontWeight: '800', color: colors.primary }}>
              {initials}
            </Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: colors.ink, fontWeight: '800', fontSize: 22 }}>
              {user.displayName}
            </Text>
            <Text style={styles.body}>{user.email}</Text>
            <Text style={styles.eyebrow}>{user.roles.map(roleLabel).join(' · ')}</Text>
          </View>
        </View>
      </Card>
      {patient && (
        <>
          <Card title="My patient record">
            <State
              loading={profile.loading && !profile.data}
              error={profile.error}
              retry={() => void profile.refresh()}
            />
            {profile.data && (
              <>
                <Row title="Patient number" detail={profile.data.patientNumber} />
                <Row title="Name" detail={`${profile.data.firstName} ${profile.data.lastName}`} />
                <Row title="Patient type" detail={roleLabel(profile.data.type)} />
                <Row title="Contact" detail={profile.data.phone || 'No phone number recorded'} />
              </>
            )}
          </Card>
          <Card title="Recent clinic visits">
            {profile.data?.visits?.map((item) => (
              <Row
                key={item.id}
                title={item.chiefComplaint || 'Clinic visit'}
                detail={dateLabel(item.visitDate)}
                status={item.status}
              />
            ))}
            {profile.data && !profile.data.visits?.length && (
              <State empty="No recent clinic visits." />
            )}
          </Card>
          <Card title="Allergies and vaccination history">
            {profile.data?.allergies
              ?.filter((item) => item.isActive)
              .map((item) => (
                <Row key={item.id} title={item.allergen} detail="Recorded allergy" />
              ))}
            {profile.data?.vaccinations?.map((item) => (
              <Row
                key={item.id}
                title={item.vaccineName}
                detail={`${item.dose} · ${dateLabel(item.receivedAt)}`}
              />
            ))}
            {profile.data &&
              !profile.data.vaccinations?.length &&
              !profile.data.allergies?.some((item) => item.isActive) && (
                <State empty="No active allergies or vaccination history recorded." />
              )}
          </Card>
          <Card title="Screening history">
            {profile.data?.screenings?.map((item) => (
              <Row
                key={item.id}
                title={item.screeningType}
                detail={`${item.result} · ${dateLabel(item.screenedAt)}`}
              />
            ))}
            {profile.data && !profile.data.screenings?.length && (
              <State empty="No screening records yet." />
            )}
          </Card>
        </>
      )}
      <Card title="Account security">
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <Icon name="shield" />
          <Text style={[styles.body, { flex: 1 }]}>
            Sign out when you finish using clinic information on this device.
          </Text>
        </View>
        <Button
          label="Sign out"
          secondary
          onPress={() =>
            Alert.alert('Sign out?', 'You will need your password to sign in again.', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Sign out',
                style: 'destructive',
                onPress: () => void signOut().catch(() => undefined),
              },
            ])
          }
        />
      </Card>
    </Screen>
  );
}
