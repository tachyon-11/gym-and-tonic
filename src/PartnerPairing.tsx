import { CameraView, useCameraPermissions } from 'expo-camera';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { post, VisitError, type Pairing } from './LiveGymSession';
import { Button, useTheme } from './ui';

export function PartnerPairing({
  token,
  onConnected,
}: {
  token: () => Promise<string>;
  onConnected: () => void;
}) {
  const { s } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [mode, setMode] = useState<'closed' | 'choose' | 'scan'>('closed');
  const [pair, setPair] = useState<Pairing>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const pending = useRef(false);
  const generation = useRef(0);
  const current = useRef<string | undefined>(undefined);

  const cancel = useCallback(() => {
    const code = current.current;
    generation.current++;
    pending.current = false;
    current.current = undefined;
    if (code) {
      void token()
        .then((key) => post(key, 'decline', { code }))
        .catch(() => {
          console.warn('Pairing cancellation unconfirmed. The code expires automatically.');
        });
    }
  }, [token]);
  useEffect(() => {
    return () => cancel();
  }, [cancel]);

  const close = useCallback(() => {
    cancel();
    setMode('closed');
    setPair(undefined);
    setMessage('');
    setBusy(false);
  }, [cancel]);

  const send = useCallback(
    async (action: 'invite' | 'scan' | 'confirm' | 'poll', code?: string) => {
      if (pending.current) return;
      pending.current = true;
      const attempt = generation.current;
      if (action !== 'poll') setBusy(true);
      setMessage('');
      try {
        const key = await token();
        if (generation.current !== attempt) return;
        const result = await post(key, action, { code });
        if (generation.current !== attempt) {
          if (action === 'invite' || action === 'scan')
            await post(key, 'decline', { code: result.code });
          return;
        }
        if (result.connected) {
          current.current = undefined;
          setPair(undefined);
          setMode('closed');
          setMessage('Training partner added.');
          onConnected();
        } else {
          current.current = result.code;
          setMode('choose');
          setNow(Date.now());
          setPair(result);
        }
      } catch (error) {
        if (generation.current !== attempt) return;
        close();
        setMessage(error instanceof VisitError ? error.message : 'Could not connect. Try again.');
        onConnected();
      } finally {
        if (generation.current === attempt) {
          pending.current = false;
          setBusy(false);
        }
      }
    },
    [close, onConnected, token],
  );

  useEffect(() => {
    if (!pair) return;
    const tick = setInterval(() => {
      if (Date.now() >= pair.expires) {
        close();
        setMessage('Code expired. Try again.');
        onConnected();
      } else setNow(Date.now());
    }, 1000);
    const poll =
      !pair.other || pair.confirmed
        ? setTimeout(() => void send('poll', pair.code), 2500)
        : undefined;
    return () => {
      clearInterval(tick);
      clearTimeout(poll);
    };
  }, [pair, close, send, onConnected]);

  async function scan() {
    const attempt = generation.current;
    try {
      const access = permission?.granted || (await requestPermission()).granted;
      if (attempt !== generation.current) return;
      if (access) setMode('scan');
      else setMessage('Allow camera access in Settings or show your QR instead.');
    } catch {
      setMessage('Camera unavailable. Show your QR instead.');
    }
  }

  return (
    <View style={s.card}>
      {mode === 'closed' ? (
        <Button
          title="Add partner"
          onPress={() => {
            setMessage('');
            setMode('choose');
          }}
        />
      ) : pair ? (
        <>
          {pair.other ? (
            <>
              <View style={s.row}>
                <Image
                  source={{ uri: `data:image/jpeg;base64,${pair.other.photo}` }}
                  style={s.avatar}
                />
                <Text style={[s.name, s.fill]}>{pair.other.name}</Text>
              </View>
              {pair.confirmed ? (
                <Text style={s.copy}>Waiting for confirmation…</Text>
              ) : (
                <Button
                  title="Add partner"
                  active
                  disabled={busy}
                  onPress={() => send('confirm', pair.code)}
                />
              )}
            </>
          ) : (
            <View style={{ alignItems: 'center' }}>
              <QRCode value={pair.code} size={176} quietZone={16} />
            </View>
          )}
          <Text style={s.copy}>
            Expires in {Math.max(0, Math.ceil((pair.expires - now) / 1000))}s
          </Text>
        </>
      ) : mode === 'scan' ? (
        <CameraView
          style={{ height: 240 }}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onMountError={() => {
            setMode('choose');
            setMessage('Camera unavailable.');
          }}
          onBarcodeScanned={({ data }) => {
            if (/^[a-f0-9-]{36}$/.test(data)) void send('scan', data);
            else setMessage('Scan a Gym & Tonic partner code.');
          }}
        />
      ) : (
        <>
          <Text style={s.copy}>
            Meet in person. Both confirm to keep each other’s name and photo.
          </Text>
          <Button title="Show my QR" disabled={busy} onPress={() => send('invite')} />
          <Button title="Scan QR" disabled={busy} onPress={scan} />
        </>
      )}
      {mode !== 'closed' && <Button title="Cancel" disabled={busy} onPress={close} />}
      {!!message && (
        <Text accessibilityRole="alert" style={s.copy}>
          {message}
        </Text>
      )}
    </View>
  );
}
