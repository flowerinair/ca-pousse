import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View, type ScrollViewInstance } from 'react-native';
import { requestPersistence } from './src/services/db';
import { AppStateProvider, useApp } from './src/state/AppState';
import HomeScreen from './src/screens/HomeScreen';
import JournalScreen from './src/screens/JournalScreen';
import MapScreen from './src/screens/MapScreen';
import Onboarding from './src/screens/Onboarding';
import ReceiveCoin from './src/screens/ReceiveCoin';
import { sealedFromLink } from './src/services/vault';
import SafetyScreen from './src/screens/SafetyScreen';
import SpeciesScreen from './src/screens/SpeciesScreen';
import SpotsScreen from './src/screens/SpotsScreen';
import { C } from './src/ui/theme';

type Tab = 'home' | 'map' | 'spots' | 'journal' | 'species' | 'safety';
const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: 'home', icon: '🍄', label: 'Accueil' },
  { id: 'map', icon: '🗺️', label: 'Carte' },
  { id: 'spots', icon: '📍', label: 'Coins' },
  { id: 'journal', icon: '📓', label: 'Carnet' },
  { id: 'species', icon: '📖', label: 'Fiches' },
  { id: 'safety', icon: '🆘', label: 'Sécurité' },
];

function Shell() {
  const app = useApp();
  const [tab, setTab] = useState<Tab>('home');
  const [mapDay, setMapDay] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const [incoming, setIncoming] = useState<string | null>(() => (typeof location !== 'undefined' ? sealedFromLink(location.href) : null));

  useEffect(() => {
    requestPersistence();
  }, []);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [tab]);

  if (incoming)
    return (
      <ScrollView style={{ flex: 1, backgroundColor: C.bg }}>
        <ReceiveCoin
          sealed={incoming}
          onDone={(coin) => {
            history.replaceState(null, '', location.pathname + location.search);
            setIncoming(null);
            if (coin) {
              app.setFocus({ lat: coin.lat, lon: coin.lon });
              setTab('map');
            }
          }}
        />
      </ScrollView>
    );

  if (!app.onboarded)
    return (
      <ScrollView style={{ flex: 1, backgroundColor: C.bg }}>
        <Onboarding />
      </ScrollView>
    );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView ref={scroll} style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
        {tab === 'home' && (
          <HomeScreen
            onOpenMap={(g, d) => {
              app.setGroupId(g);
              setMapDay(d);
              setTab('map');
            }}
          />
        )}
        {tab === 'map' && <MapScreen key={mapDay} initialDay={mapDay} />}
        {tab === 'spots' && (
          <SpotsScreen
            onShowOnMap={(lat, lon) => {
              app.setFocus({ lat, lon });
              setTab('map');
            }}
          />
        )}
        {tab === 'journal' && (
          <JournalScreen
            onShowOnMap={(lat, lon) => {
              app.setFocus({ lat, lon });
              setTab('map');
            }}
          />
        )}
        {tab === 'species' && <SpeciesScreen />}
        {tab === 'safety' && <SafetyScreen />}
      </ScrollView>
      <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: C.line, backgroundColor: '#fff', paddingBottom: 18, paddingTop: 6 }} accessibilityRole="tablist">
        {TABS.map((t) => (
          <Pressable key={t.id} onPress={() => setTab(t.id)} style={{ flex: 1, alignItems: 'center', paddingVertical: 4, minHeight: 52 }} accessibilityRole="tab" accessibilityState={{ selected: tab === t.id }} testID={`tab-${t.id}`}>
            <Text style={{ fontSize: 22 }}>{t.icon}</Text>
            <Text style={{ fontSize: 12, color: tab === t.id ? C.greenDark : C.muted, fontWeight: tab === t.id ? '800' : '500' }}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function App() {
  return (
    <AppStateProvider>
      <StatusBar style="dark" />
      <Shell />
    </AppStateProvider>
  );
}
