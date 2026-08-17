import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import AuthStack from './AuthStack';
import MainStack from './MainStack';
import { useAuthBootstrap } from '../hooks/useAuth';
import LoadingSpinner from '../components/LoadingSpinner';
import { markStartupComplete } from '../utils/performanceMetrics';
import { navigationLinking } from './linking';

const RootStack = createNativeStackNavigator<RootStackParamList>();

export default function AppNavigator() {
  const { isLoading, isAuthenticated } = useAuthBootstrap();

  useEffect(() => {
    if (!isLoading) {
      markStartupComplete();
    }
  }, [isLoading]);

  if (isLoading) {
    return <LoadingSpinner message="Loading…" />;
  }

  return (
    <NavigationContainer linking={navigationLinking} fallback={<LoadingSpinner message="Opening link…" />}>
      <RootStack.Navigator screenOptions={{ headerShown: false }}>
        {isAuthenticated ? (
          <RootStack.Screen name="Main" component={MainStack} />
        ) : (
          <RootStack.Screen name="Auth" component={AuthStack} />
        )}
      </RootStack.Navigator>
    </NavigationContainer>
  );
}