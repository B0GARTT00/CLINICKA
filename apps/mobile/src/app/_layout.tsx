import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { AuthProvider, useAuth } from '../lib/auth';
import { Button, colors, Logo, State } from '../components/ui';

function Navigation() {
  const { loading, session, restoreError, restore, signOut } = useAuth();
  if (loading || restoreError)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          gap: 20,
        }}
      >
        <Logo />
        <State loading={loading} error={restoreError} retry={() => void restore()} />
        {restoreError && (
          <Button label="Return to sign-in" secondary onPress={() => void signOut()} />
        )}
      </View>
    );
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    >
      <Stack.Protected guard={Boolean(session)}>
        <Stack.Screen name="(portal)" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Navigation />
    </AuthProvider>
  );
}
