import { Image, ScrollView, Switch, Text, View } from 'react-native';
import { Miniature, Wordmark } from './Brand';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, lightTheme } from './ui';

type Props = {
  ready: boolean;
  adult: boolean;
  setAdult: (value: boolean) => void;
  busy: boolean;
  configured: boolean;
  login: () => void;
  error: string;
};

export function SignIn({ ready, adult, setAdult, busy, configured, login, error }: Props) {
  const { s, mint } = lightTheme;
  return (
    <SafeAreaView style={s.base}>
      <ScrollView style={s.frame} contentContainerStyle={{ flexGrow: 1, padding: 24, gap: 16 }}>
        <View style={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 28 }}>
          <Image
            source={require('../assets/launcher.png')}
            style={{ width: 76, height: 76, borderRadius: 19 }}
          />
          <Wordmark welcome />
          <Miniature scene="Around" />
        </View>
        {ready && (
          <>
            <View style={[s.row, { justifyContent: 'center', minHeight: 48 }]}>
              <Switch
                trackColor={{ true: mint }}
                thumbColor="#fff"
                accessibilityLabel="I am 18 or older"
                value={adult}
                onValueChange={setAdult}
              />
              <Text style={s.copy}>I am 18 or older</Text>
            </View>
            <Button
              active
              title={busy ? 'Signing in…' : 'Sign in with Google'}
              disabled={!configured || !adult || busy}
              onPress={login}
            />
            {(!configured || error) && (
              <Text accessibilityRole="alert" style={s.error}>
                {configured ? error : 'Google sign-in is not configured.'}
              </Text>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
