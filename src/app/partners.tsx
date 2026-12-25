import { useState } from 'react';
import { Gym } from '../Gym';
import { LiveGym } from '../LiveGym';
import { usePreview } from '../preview';

export default function Partners() {
  const { p, token } = usePreview();
  const [demo, setDemo] = useState(false);
  return demo ? (
    <Gym exit={() => setDemo(false)} />
  ) : (
    <LiveGym p={p} token={token} onDemo={() => setDemo(true)} />
  );
}
