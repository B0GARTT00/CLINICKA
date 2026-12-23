import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { Icon, colors, type IconName } from '../../components/ui';
import { isPatient } from '../../lib/api';
import { useAuth } from '../../lib/auth';

export default function PortalLayout() {
  const { session } = useAuth();
  const patient = session ? isPatient(session.user) : false;
  const tabIcon =
    (name: IconName) =>
    ({ color, size }: { color: ColorValue; size: number }) => (
      <Icon name={name} color={color} size={size} />
    );
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: '#fff', borderTopColor: colors.border, paddingTop: 5 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: tabIcon('home') }} />
      <Tabs.Screen
        name="work"
        options={{ title: patient ? 'Health' : 'Clinic', tabBarIcon: tabIcon('work') }}
      />
      <Tabs.Screen name="inbox" options={{ title: 'Inbox', tabBarIcon: tabIcon('inbox') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: tabIcon('profile') }} />
    </Tabs>
  );
}
