import { Redirect, useLocalSearchParams } from 'expo-router';
import { Social } from '../Social';
import { pilotVenues } from '../circleVenues';

export default function Partners() {
  const { venue } = useLocalSearchParams<{ venue?: string }>();
  const place = pilotVenues.find((item) => item.id === venue);
  return place ? <Social key={place.id} venue={place} /> : <Redirect href="/" />;
}
