import { CameraView, useCameraPermissions } from 'expo-camera';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { post, VisitError, type Pairing } from './LiveGymSession';
import { circleNfc } from './circleNfc';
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
  const [mode, setMode] = useState<'closed' | 'choose' | 'scan' | 'tap' | 'tap-read'>('closed');
  const [sharing, setSharing] = useState(false);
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
    setSharing(false);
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
          setSharing(false);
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

  const readTap = mode === 'tap-read' && !pair;
  const tapCode = sharing && !pair?.other ? pair?.code : undefined;
  const tapExpiry = tapCode ? pair?.expires : undefined;
  useEffect(() => {
    const nfc = circleNfc;
    if (!nfc || (!readTap && !tapCode)) return;
    let stopped = false;
    const subscription = readTap
      ? nfc.addListener('onCode', ({ code }) => {
          if (!stopped) void send('scan', code);
        })
      : undefined;
    const readError = readTap
      ? nfc.addListener('onReadError', () => {
          if (!stopped) setMessage('Tap again or use QR.');
        })
      : undefined;
    const start = tapCode && tapExpiry
      ? nfc.share(tapCode, Math.min(60000, Math.max(0, tapExpiry - Date.now())))
      : nfc.read();
    const timeout = readTap ? setTimeout(() => {
      close();
      setMessage('No tap received. Try again or use QR.');
    }, 60000) : undefined;
    void start.catch((error: unknown) => {
      if (stopped) return;
      close();
      setMessage(error instanceof Error ? error.message : 'NFC unavailable. Use QR instead.');
    });
    return () => {
      stopped = true;
      clearTimeout(timeout);
      subscription?.remove();
      readError?.remove();
      void nfc.stop().catch(() => console.warn('Could not stop NFC pairing.'));
    };
  }, [readTap, tapCode, tapExpiry, close, send]);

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
              ) : sharing ? (
                <Text style={s.copy}>Ask your partner to select Read a tap, then hold the backs of your unlocked phones together.</Text>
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
      ) : mode === 'tap-read' ? (
        <>
          <Text style={s.copy}>Ask your partner to select Share by tap, then hold the backs of your unlocked phones together.</Text>
          <Button title="Use QR instead" disabled={busy} onPress={() => setMode('choose')} />
        </>
      ) : mode === 'tap' ? (
        <>
          <Text style={s.copy}>One person shares and the other reads. Both confirm the connection.</Text>
          <Button title="Share by tap" active disabled={busy} onPress={() => {
            setSharing(true);
            void send('invite');
          }} />
          <Button title="Read a tap" disabled={busy} onPress={() => setMode('tap-read')} />
          <Button title="Use QR instead" disabled={busy} onPress={() => setMode('choose')} />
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
          {circleNfc?.isSupported() && (
            <Button title="Tap to connect" icon="radio" disabled={busy} onPress={() => {
              setMessage('');
              setMode('tap');
            }} />
          )}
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
