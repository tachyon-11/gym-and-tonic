import { useState } from 'react';
import { Image, Platform, Text, View } from 'react-native';
import * as Picker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { tonicRequest } from './Tonic';
import { Button, useTheme } from './ui';

export function Equipment() {
  const { s } = useTheme();
  const [photo, setPhoto] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function pick(camera: boolean) {
    setError('');
    try {
      if (
        camera &&
        Platform.OS !== 'web' &&
        !(await Picker.requestCameraPermissionsAsync()).granted
      ) {
        setError('Allow camera access in Settings or choose a photo.');
        return;
      }
      const result = camera
        ? await Picker.launchCameraAsync({ cameraType: Picker.CameraType.back })
        : await Picker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (result.canceled) return;
      setBusy(true);
      const { uri, width, height } = result.assets[0];
      const image = ImageManipulator.manipulate(uri);
      if (Math.max(width, height) > 1024) {
        image.resize(width > height ? { width: 1024 } : { height: 1024 });
      }
      const rendered = await image.renderAsync();
      const { base64 } = await rendered.saveAsync({
        format: SaveFormat.JPEG,
        compress: 0.8,
        base64: true,
      });
      if (!base64) throw new Error('Could not prepare the image.');
      setPhoto(base64);
      setAnswer('');
    } catch {
      setError('Could not open the camera or photo. Try choosing a JPEG or PNG.');
    } finally {
      setBusy(false);
    }
  }

  async function identify() {
    setBusy(true);
    setError('');
    try {
      const { reply } = await tonicRequest('equipment', JSON.stringify({ photo }));
      if (typeof reply !== 'string' || !reply.trim())
        throw new Error('No result. Try another angle.');
      setAnswer(reply);
    } catch (e) {
      setError(
        e instanceof TypeError
          ? 'Start npm run voice to identify equipment.'
          : e instanceof Error
            ? e.message
            : 'Could not identify equipment.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={s.card}>
      {photo ? (
        <Image
          source={{ uri: `data:image/jpeg;base64,${photo}` }}
          accessibilityLabel="Machine photo"
          style={{ width: '100%', height: 185 }}
          resizeMode="contain"
        />
      ) : (
        <Text style={s.copy}>Include the machine and label, not people.</Text>
      )}
      <View style={[s.row, { justifyContent: 'center' }]}>
        <Button
          icon="camera"
          title={photo ? 'Retake' : 'Take photo'}
          active={!photo}
          disabled={busy}
          onPress={() => pick(true)}
        />
        <Button icon="image" title="Choose photo" disabled={busy} onPress={() => pick(false)} />
      </View>
      {busy ? (
        <Text style={s.copy}>Processing…</Text>
      ) : answer ? (
        <>
          <Text style={s.label}>AI SUGGESTION</Text>
          <Text selectable style={s.copy}>
            {answer}
          </Text>
        </>
      ) : photo ? (
        <Button title="Send to Sarvam to identify" active onPress={identify} />
      ) : null}
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
    </View>
  );
}
