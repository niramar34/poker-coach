// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/** Root component: providers + screen routing. */
import { AppProvider } from './state';
import { useRoute } from './ui/router';
import { HomeScreen, SetupScreen, StatsScreen, GlossaryScreen, SettingsScreen } from './ui/screens/Menus';
import { PathScreen, LessonScreen, QuizScreen, LibraryScreen } from './ui/screens/Learn';
import { TableScreen } from './ui/screens/Table';

function Screens() {
  const route = useRoute();
  switch (route.name) {
    case 'setup': return <SetupScreen />;
    case 'table': return <TableScreen />;
    case 'path': return <PathScreen />;
    case 'lesson': return <LessonScreen key={route.stage} stage={route.stage} />;
    case 'quiz': return <QuizScreen key={route.stage} stage={route.stage} />;
    case 'library': return <LibraryScreen />;
    case 'glossary': return <GlossaryScreen />;
    case 'stats': return <StatsScreen />;
    case 'settings': return <SettingsScreen />;
    default: return <HomeScreen />;
  }
}

export default function App() {
  return (
    <AppProvider>
      <Screens />
    </AppProvider>
  );
}
