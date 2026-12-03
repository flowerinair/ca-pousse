import { useRef } from 'react';
import { Pressable, Text } from 'react-native';
import { C } from '../ui/theme';

/** Opens the camera (or photo library) on the phone. */
export default function PhotoPicker({ onPick, label = '📷 Photo' }: { onPick: (file: File) => void; label?: string }) {
  const input = useRef<HTMLInputElement | null>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPick(f);
          e.target.value = '';
        }}
      />
      <Pressable onPress={() => input.current?.click()} style={{ borderWidth: 2, borderColor: C.green, borderRadius: 14, padding: 14, minHeight: 56, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button">
        <Text style={{ color: C.greenDark, fontSize: 18, fontWeight: '700' }}>{label}</Text>
      </Pressable>
    </>
  );
}
