import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Gym } from '../Gym';
import { pilotVenues } from '../circleVenues';

export default function Partners() {
  const { demo: preview, venue } = useLocalSearchParams<{ demo?: string; venue?: string }>();
  return preview === '1' ? <Gym venueName={pilotVenues.find(place=>place.id===venue)?.name} exit={() => router.replace('/')} /> : <Redirect href="/" />;
}
