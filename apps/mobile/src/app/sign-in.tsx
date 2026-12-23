import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Button, Card, colors, Heading, Icon, Logo, Screen, State, styles } from '../components/ui';
import { useAuth } from '../lib/auth';

export default function SignIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit() {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter your valid institutional email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen>
        <View style={{ marginTop: 26, marginBottom: 10 }}>
          <Logo />
        </View>
        <View style={{ padding: 22, gap: 12, borderRadius: 22, backgroundColor: colors.ink }}>
          <View
            style={{
              backgroundColor: '#DDEFE5',
              width: 48,
              height: 48,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="heart" />
          </View>
          <Text style={{ fontSize: 29, lineHeight: 35, fontWeight: '800', color: '#fff' }}>
            Your campus health, within reach.
          </Text>
          <Text style={{ fontSize: 14, color: '#C7DFD5', lineHeight: 21 }}>
            Access your clinic account, health information, and daily clinic work from your phone.
          </Text>
        </View>
        <Card>
          <Heading title="Welcome back" description="Sign in using your CLINICKA account." />
          <View>
            <Text style={styles.label}>Email address</Text>
            <TextInput
              accessibilityLabel="Email address"
              style={styles.input}
              placeholder="name@brokenshire.edu.ph"
              placeholderTextColor={colors.muted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                setError(null);
              }}
              editable={!busy}
            />
          </View>
          <View>
            <Text style={styles.label}>Password</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput
                accessibilityLabel="Password"
                style={[styles.input, { flex: 1 }]}
                placeholder="Enter password"
                placeholderTextColor={colors.muted}
                secureTextEntry={!show}
                autoCapitalize="none"
                autoComplete="current-password"
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  setError(null);
                }}
                editable={!busy}
                onSubmitEditing={() => void submit()}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => setShow(!show)}
                style={{ padding: 12 }}
              >
                <Text style={{ color: colors.primary, fontWeight: '700' }}>
                  {show ? 'Hide' : 'Show'}
                </Text>
              </Pressable>
            </View>
          </View>
          {error && <State error={error} />}
          <Button label="Sign in" busy={busy} onPress={() => void submit()} />
          <Text style={styles.body}>
            Use your existing patient or clinic personnel account. Contact the clinic if you need
            help accessing your account.
          </Text>
        </Card>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
        >
          <Icon name="shield" size={16} />
          <Text style={styles.body}>Protected clinic access</Text>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
