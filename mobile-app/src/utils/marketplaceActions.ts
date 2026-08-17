import { Alert, Linking, Share } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ad, MainStackParamList } from '../types';
import { APP_CONFIG, LEGAL_URLS } from './constants';
import { formatPrice } from './formatters';
import { createConversation } from '../api/chat';

export function getAdDeepLink(ad: Ad): string {
  return `${APP_CONFIG.DEEP_LINK_SCHEME}://ad/${ad.id}`;
}

export function getAdShareUrl(ad: Ad): string {
  return `${LEGAL_URLS.site}/ad/${ad.id}`;
}

export function getStorefrontDeepLink(advertiserId: number): string {
  return `${APP_CONFIG.DEEP_LINK_SCHEME}://store/${advertiserId}`;
}

export function getStorefrontShareUrl(advertiserId: number): string {
  return `${LEGAL_URLS.site}/store/${advertiserId}`;
}

export async function shareStorefront(name: string, advertiserId: number): Promise<void> {
  const webUrl = getStorefrontShareUrl(advertiserId);
  const deepLink = getStorefrontDeepLink(advertiserId);
  await Share.share({
    message: [name, webUrl, deepLink].filter(Boolean).join('\n'),
    url: webUrl,
    title: name,
  });
}

export async function shareAd(ad: Ad): Promise<void> {
  const webUrl = getAdShareUrl(ad);
  const deepLink = getAdDeepLink(ad);
  const price = ad.price != null ? formatPrice(ad.price) : '';
  await Share.share({
    message: [ad.title, price, webUrl, deepLink].filter(Boolean).join('\n'),
    url: webUrl,
    title: ad.title,
  });
}

export async function openWhatsAppContact(ad: Ad, phone?: string): Promise<void> {
  const text = encodeURIComponent(`${ad.title}\n${getAdShareUrl(ad)}`);
  const number = phone?.replace(/\D/g, '');
  if (!number) {
    Alert.alert('WhatsApp', 'Seller phone number is not available for this listing.');
    return;
  }
  const url = `whatsapp://send?phone=${number}&text=${text}`;
  const supported = await Linking.canOpenURL(url);
  if (!supported) {
    Alert.alert('WhatsApp', 'WhatsApp is not installed on this device.');
    return;
  }
  await Linking.openURL(url);
}

export async function callSeller(phone?: string): Promise<void> {
  const number = phone?.replace(/\s/g, '');
  if (!number) {
    Alert.alert('Call', 'Seller phone number is not available for this listing.');
    return;
  }
  const url = `tel:${number}`;
  const supported = await Linking.canOpenURL(url);
  if (!supported) {
    Alert.alert('Call', 'Unable to start a phone call on this device.');
    return;
  }
  await Linking.openURL(url);
}

type MarketplaceNav = NativeStackNavigationProp<MainStackParamList>;

export async function messageSeller(
  navigation: MarketplaceNav,
  ad: Ad
): Promise<void> {
  if (!ad.advertiser_id) {
    Alert.alert('Message', 'Seller information is not available for this listing.');
    return;
  }
  try {
    const conversation = await createConversation(ad.advertiser_id, {
      adId: ad.id,
      title: ad.title,
    });
    navigation.navigate('Chat', {
      conversationId: conversation.id,
      otherUserName: ad.seller_name ?? `Seller #${ad.advertiser_id}`,
      adId: ad.id,
      sellerId: ad.advertiser_id,
    });
  } catch {
    Alert.alert('Message', 'Could not start a conversation. Try again from Messages.', [
      { text: 'Open Messages', onPress: () => navigation.navigate('Conversations') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }
}
