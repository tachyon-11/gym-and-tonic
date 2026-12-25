import { Gym } from '../Gym';
import { usePreview } from '../preview';

export default function Partners() {
  const { p, connect } = usePreview();
  return <Gym p={p} connect={connect} />;
}
