import { configureStore } from '@reduxjs/toolkit';
import authReducer from './authSlice';
import adsReducer from './adsSlice';
import recommendationsReducer from './recommendationsSlice';
import notificationsReducer from './notificationsSlice';
import profileReducer from './profileSlice';
import sellersReducer from './sellersSlice';
import socialReducer from './socialSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    ads: adsReducer,
    recommendations: recommendationsReducer,
    notifications: notificationsReducer,
    profile: profileReducer,
    sellers: sellersReducer,
    social: socialReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({ serializableCheck: false })
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
