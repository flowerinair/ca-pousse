import { Text, View } from 'react-native';
import type { MapViewProps } from './MapView.types';

/**
 * Native placeholder. The app ships as an installable web app (PWA); the map lives in MapView.web.tsx.
 * If a native build is made later, plug @maplibre/maplibre-react-native here.
 */
export default function MapView({ height = 320 }: MapViewProps) {
  return (
    <View style={{ height, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e8f5e9', borderRadius: 16 }}>
      <Text>La carte est disponible dans la version web de l’appli.</Text>
    </View>
  );
}
