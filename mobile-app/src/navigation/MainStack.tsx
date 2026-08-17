import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MainStackParamList } from '../types';
import TabNavigator from './TabNavigator';
import AdDetailsScreen from '../screens/AdDetailsScreen';
import ConversationsScreen from '../screens/ConversationsScreen';
import ChatScreen from '../screens/ChatScreen';
import TrustProfileScreen from '../screens/TrustProfileScreen';
import ReviewsScreen from '../screens/ReviewsScreen';
import VerificationScreen from '../screens/VerificationScreen';
import DisputeScreen from '../screens/DisputeScreen';
import StorefrontScreen from '../screens/StorefrontScreen';
import StoreDashboardScreen from '../screens/StoreDashboardScreen';
import InventoryScreen from '../screens/InventoryScreen';
import SellerAnalyticsScreen from '../screens/SellerAnalyticsScreen';
import CartScreen from '../screens/CartScreen';
import CheckoutScreen from '../screens/CheckoutScreen';
import OrdersScreen from '../screens/OrdersScreen';
import OrderDetailsScreen from '../screens/OrderDetailsScreen';
import AdvancedSearchScreen from '../screens/AdvancedSearchScreen';
import SearchResultsScreen from '../screens/SearchResultsScreen';
import NearbyScreen from '../screens/NearbyScreen';
import TrendingScreen from '../screens/TrendingScreen';
import SellerPromotionScreen from '../screens/SellerPromotionScreen';
import CampaignDashboardScreen from '../screens/CampaignDashboardScreen';
import RevenueAnalyticsScreen from '../screens/RevenueAnalyticsScreen';
import MarketplaceAssistantScreen from '../screens/MarketplaceAssistantScreen';
import SmartSearchScreen from '../screens/SmartSearchScreen';
import SellerInsightsScreen from '../screens/SellerInsightsScreen';
import DiscoveryHomeScreen from '../screens/DiscoveryHomeScreen';
import AdRecoveryScreen from '../screens/AdRecoveryScreen';
import DiscoverySearchResultsScreen from '../screens/DiscoverySearchResultsScreen';
import SupportTicketsScreen from '../screens/SupportTicketsScreen';
import CreateTicketScreen from '../screens/CreateTicketScreen';
import TicketDetailsScreen from '../screens/TicketDetailsScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import SavedSearchesScreen from '../screens/SavedSearchesScreen';
import RecentlyViewedScreen from '../screens/RecentlyViewedScreen';
import FollowingScreen from '../screens/FollowingScreen';
import CollectionsScreen from '../screens/CollectionsScreen';
import CollectionDetailsScreen from '../screens/CollectionDetailsScreen';
import ComparisonScreen from '../screens/ComparisonScreen';
import AlertsScreen from '../screens/AlertsScreen';
import SellerCouponsScreen from '../screens/SellerCouponsScreen';
import LanguageSwitcherScreen from '../localization/LanguageSwitcherScreen';

const Stack = createNativeStackNavigator<MainStackParamList>();

export default function MainStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="Tabs"
        component={TabNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="AdDetails"
        component={AdDetailsScreen}
        options={{ title: 'Ad Details', headerBackTitle: 'Back' }}
      />
      <Stack.Screen
        name="Conversations"
        component={ConversationsScreen}
        options={{ title: 'Messages' }}
      />
      <Stack.Screen
        name="Chat"
        component={ChatScreen}
        options={{ title: 'Chat' }}
      />
      <Stack.Screen
        name="TrustProfile"
        component={TrustProfileScreen}
        options={{ title: 'Trust Profile' }}
      />
      <Stack.Screen
        name="Reviews"
        component={ReviewsScreen}
        options={{ title: 'Reviews' }}
      />
      <Stack.Screen
        name="Verification"
        component={VerificationScreen}
        options={{ title: 'Verification' }}
      />
      <Stack.Screen
        name="Disputes"
        component={DisputeScreen}
        options={{ title: 'Disputes' }}
      />
      <Stack.Screen
        name="Store"
        component={StorefrontScreen}
        options={{ title: 'Storefront' }}
      />
      <Stack.Screen
        name="StoreDashboard"
        component={StoreDashboardScreen}
        options={{ title: 'Store Dashboard' }}
      />
      <Stack.Screen
        name="Inventory"
        component={InventoryScreen}
        options={{ title: 'Inventory' }}
      />
      <Stack.Screen
        name="SellerAnalytics"
        component={SellerAnalyticsScreen}
        options={{ title: 'Seller Analytics' }}
      />
      <Stack.Screen
        name="Cart"
        component={CartScreen}
        options={{ title: 'Cart' }}
      />
      <Stack.Screen
        name="Checkout"
        component={CheckoutScreen}
        options={{ title: 'Checkout' }}
      />
      <Stack.Screen
        name="Orders"
        component={OrdersScreen}
        options={{ title: 'Orders' }}
      />
      <Stack.Screen
        name="OrderDetails"
        component={OrderDetailsScreen}
        options={{ title: 'Order Details' }}
      />
      <Stack.Screen
        name="AdvancedSearch"
        component={AdvancedSearchScreen}
        options={{ title: 'Search' }}
      />
      <Stack.Screen
        name="SearchResults"
        component={SearchResultsScreen}
        options={{ title: 'Results' }}
      />
      <Stack.Screen
        name="Nearby"
        component={NearbyScreen}
        options={{ title: 'Nearby' }}
      />
      <Stack.Screen
        name="Trending"
        component={TrendingScreen}
        options={{ title: 'Trending' }}
      />
      <Stack.Screen
        name="SellerPromotion"
        component={SellerPromotionScreen}
        options={{ title: 'Promotions' }}
      />
      <Stack.Screen
        name="CampaignDashboard"
        component={CampaignDashboardScreen}
        options={{ title: 'Campaigns' }}
      />
      <Stack.Screen
        name="RevenueAnalytics"
        component={RevenueAnalyticsScreen}
        options={{ title: 'Revenue' }}
      />
      <Stack.Screen
        name="MarketplaceAssistant"
        component={MarketplaceAssistantScreen}
        options={{ title: 'AI Assistant' }}
      />
      <Stack.Screen
        name="SmartSearch"
        component={SmartSearchScreen}
        options={{ title: 'Smart Search' }}
      />
      <Stack.Screen
        name="SellerInsights"
        component={SellerInsightsScreen}
        options={{ title: 'AI Insights' }}
      />
      <Stack.Screen
        name="DiscoveryHome"
        component={DiscoveryHomeScreen}
        options={{ title: 'Discovery' }}
      />
      <Stack.Screen
        name="AdRecovery"
        component={AdRecoveryScreen}
        options={{ title: 'Ad Recovery' }}
      />
      <Stack.Screen
        name="DiscoverySearchResults"
        component={DiscoverySearchResultsScreen}
        options={{ title: 'Discovery Results' }}
      />
      <Stack.Screen name="SupportTickets" component={SupportTicketsScreen} options={{ title: 'Support' }} />
      <Stack.Screen name="CreateTicket" component={CreateTicketScreen} options={{ title: 'New ticket' }} />
      <Stack.Screen name="TicketDetails" component={TicketDetailsScreen} options={{ title: 'Ticket' }} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: 'Notifications' }} />
      <Stack.Screen name="SavedSearches" component={SavedSearchesScreen} options={{ title: 'Saved searches' }} />
      <Stack.Screen name="RecentlyViewed" component={RecentlyViewedScreen} options={{ title: 'Recently viewed' }} />
      <Stack.Screen name="Following" component={FollowingScreen} options={{ title: 'Following' }} />
      <Stack.Screen name="Collections" component={CollectionsScreen} options={{ title: 'Collections' }} />
      <Stack.Screen name="CollectionDetails" component={CollectionDetailsScreen} options={{ title: 'Collection' }} />
      <Stack.Screen name="Comparison" component={ComparisonScreen} options={{ title: 'Compare' }} />
      <Stack.Screen name="Alerts" component={AlertsScreen} options={{ title: 'Alerts' }} />
      <Stack.Screen name="SellerCoupons" component={SellerCouponsScreen} options={{ title: 'Coupons' }} />
      <Stack.Screen name="LanguageSettings" component={LanguageSwitcherScreen} options={{ title: 'Language' }} />
    </Stack.Navigator>
  );
}
