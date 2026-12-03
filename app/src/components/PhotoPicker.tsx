import { Text } from 'react-native';

/** Native placeholder (the app ships as a web app). */
export default function PhotoPicker(_: { onPick: (file: File) => void; label?: string; accept?: string; camera?: boolean; testID?: string }) {
  return <Text>Photo disponible dans la version web.</Text>;
}
