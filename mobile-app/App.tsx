import React, { useEffect } from 'react';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { store } from './src/store';
import AppNavigator from './src/navigation/AppNavigator';
import { ThemeProvider } from './src/theme/ThemeProvider';
import { LocalizationProvider } from './src/localization/LocalizationProvider';
import { markStartup } from './src/utils/performanceMetrics';

markStartup();

export default function App() {
  useEffect(() => {
    // Startup complete after first paint of root tree
  }, []);

  return (    <Provider store={store}>
      <ThemeProvider>
        <LocalizationProvider>
          <SafeAreaProvider>
            <AppNavigator />
          </SafeAreaProvider>
        </LocalizationProvider>
      </ThemeProvider>
    </Provider>
  );
}
