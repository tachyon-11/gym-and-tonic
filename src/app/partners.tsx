import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Gym } from '../Gym';
import { LiveGym } from '../LiveGym';
import { pilotVenues } from '../circleVenues';
import { usePreview } from '../preview';

export default function Partners() {
  const { p, token } = usePreview();
  const { demo: preview, venue } = useLocalSearchParams<{ demo?: string; venue?: string }>();
  const [demo, setDemo] = useState(false);
  return demo || preview === '1' ? (
    <Gym
      venueName={preview === '1' ? pilotVenues.find((place) => place.id === venue)?.name : undefined}
      exit={() => (preview === '1' ? router.replace('/circle') : setDemo(false))}
    />
  ) : (
    <LiveGym p={p} token={token} onDemo={() => setDemo(true)} />
  );
}
