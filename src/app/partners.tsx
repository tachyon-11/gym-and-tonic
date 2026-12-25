import { useState } from 'react';
import { Text } from 'react-native';
import { Gym } from '../Gym';
import { LiveGym } from '../LiveGym';
import { usePreview } from '../preview';
import { Button, useTheme } from '../ui';

export default function Partners() {
  const { p, connect, token } = usePreview();
  const { s } = useTheme();
  const [demo, setDemo] = useState(false);
  return (
    <>
      <Text style={s.title}>{demo ? 'Here now · Demo' : 'Here now'}</Text>
      {demo ? (
        <>
          <Button title="Exit demo" onPress={() => setDemo(false)} />
          <Text style={s.copy}>Sample members and simulated invitations only.</Text>
          <Gym p={p} connect={connect} />
        </>
      ) : (
        <LiveGym p={p} token={token} onDemo={() => setDemo(true)} />
      )}
    </>
  );
}
