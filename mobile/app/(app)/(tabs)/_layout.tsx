// Main tabs: header (logo, activity bell, menu), session bar, bottom navigation with a raised Write button.
import { Tabs, type BottomTabBarProps } from "expo-router/js-tabs";
import { router, usePathname } from "expo-router";
import { Award, BarChart3, Bell, Bookmark, Clapperboard, Compass, Home, Leaf, Menu, PlayCircle, Plus, ScanSearch, Settings, Shield, User, Users } from "lucide-react-native";
import { useState, type ComponentType } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { activityFor, useStore } from "@/lib/store";
import { fonts, useTheme } from "@m/theme";
import { Logo } from "@m/ui/brand";
import { Avatar, IconButton, T } from "@m/ui/core";
import { SessionBar } from "@m/ui/session";
import { Sheet } from "@m/ui/social";

type Icon = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

const MENU: { href: string; label: string; sub: string; Icon: Icon; admin?: boolean }[] = [
  { href: "/saved", label: "Saved for later", sub: "Posts you kept", Icon: Bookmark },
  { href: "/demo", label: "Guided demo", sub: "Walk through every idea in a few minutes", Icon: PlayCircle },
  { href: "/studio", label: "Studio", sub: "Your posts and how readers valued them", Icon: BarChart3 },
  { href: "/wellbeing", label: "Time well spent", sub: "Sessions, receipts and patterns", Icon: Leaf },
  { href: "/rewards", label: "Merit & Cred", sub: "What your contributions earned", Icon: Award },
  { href: "/lens", label: "Compound Lens", sub: "Check content for attention traps", Icon: ScanSearch },
  { href: "/admin", label: "Moderation", sub: "Review queue and appeals", Icon: Shield, admin: true },
  { href: "/settings", label: "Settings", sub: "Profile, topics, theme and account", Icon: Settings },
];

function AppHeader() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const user = useStore((s) => s.user);
  const posts = useStore((s) => s.posts);
  const ledger = useStore((s) => s.ledger);
  const seenAt = useStore((s) => s.activitySeenAt);
  const unread = activityFor({ posts, user, ledger }).filter((i) => i.at > seenAt).length;
  const go = (href: string) => {
    setMenu(false);
    router.push(href as never);
  };
  if (pathname.endsWith("/clips")) return null;
  return (
    <View style={{ backgroundColor: c.card }}>
      <View style={{ paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: c.line }}>
        <View style={{ height: 56, flexDirection: "row", alignItems: "center", paddingLeft: 18, paddingRight: 8, gap: 2 }}>
          <Pressable onPress={() => router.navigate("/feed")} style={{ flex: 1 }} accessibilityLabel="Your space">
            <Logo />
          </Pressable>
          <IconButton label="Activity" badge={unread > 0} onPress={() => router.push("/activity")}>
            <Bell size={21} color={c.ink} strokeWidth={1.8} />
          </IconButton>
          <IconButton label="Menu" onPress={() => setMenu(true)}>
            <Menu size={22} color={c.ink} strokeWidth={1.8} />
          </IconButton>
        </View>
      </View>
      <SessionBar />
      <Sheet open={menu} onClose={() => setMenu(false)}>
        {user ? (
          <Pressable onPress={() => go(`/u/${user.handle}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingBottom: 14, marginBottom: 6, borderBottomWidth: 1, borderBottomColor: c.line }}>
            <Avatar name={user.name} size={42} />
            <View style={{ flex: 1 }}>
              <T v="heading">{user.name}</T>
              <T v="small" color={c.muted}>@{user.handle}</T>
            </View>
          </Pressable>
        ) : null}
        {MENU.filter((m) => !m.admin || user?.role === "admin").map(({ href, label, sub, Icon }) => (
          <Pressable key={href} onPress={() => go(href)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 11, paddingHorizontal: 4, borderRadius: 14, backgroundColor: pressed ? c.paper2 : "transparent" })}>
            <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.paper2, alignItems: "center", justifyContent: "center" }}>
              <Icon size={18} color={c.ink} strokeWidth={1.8} />
            </View>
            <View style={{ flex: 1 }}>
              <T v="body" weight="semi" style={{ fontSize: 15 }}>{label}</T>
              <T v="tiny" color={c.muted}>{sub}</T>
            </View>
          </Pressable>
        ))}
      </Sheet>
    </View>
  );
}

const TABS: Record<string, { label: string; Icon: Icon }> = {
  feed: { label: "Home", Icon: Home },
  explore: { label: "Explore", Icon: Compass },
  clips: { label: "Clips", Icon: Clapperboard },
  circles: { label: "Circles", Icon: Users },
  me: { label: "You", Icon: User },
};

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  if (state.routes[state.index]?.name === "clips") return null;
  const routes = state.routes.filter((r) => TABS[r.name]);
  const button = (route: (typeof routes)[number]) => {
    const { label, Icon } = TABS[route.name];
    const focused = state.routes[state.index]?.key === route.key;
    const color = focused ? c.ink : c.muted;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        onPress={() => {
          if (!focused) navigateToTab(route.key);
        }}
        style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 3, paddingVertical: 6 }}
      >
        <Icon size={22} color={color} strokeWidth={focused ? 2.1 : 1.7} />
        <Text style={{ fontFamily: focused ? fonts.sansSemi : fonts.sans, fontSize: 10.5, color }}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: c.card, borderTopWidth: 1, borderTopColor: c.line, paddingBottom: Math.max(insets.bottom, 8), paddingTop: 6, paddingHorizontal: 6 }}>
      {routes.slice(0, 3).map(button)}
      <View style={{ flex: 1, alignItems: "center" }}>
        <Pressable
          accessibilityLabel="Write a post"
          onPress={() => router.push("/create")}
          style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 26, marginTop: -22, backgroundColor: c.ink, alignItems: "center", justifyContent: "center", borderWidth: 4, borderColor: c.paper, transform: [{ scale: pressed ? 0.95 : 1 }], elevation: 4 })}
        >
          <Plus size={24} color={c.paper} strokeWidth={2.2} />
        </Pressable>
        <Text style={{ fontFamily: fonts.sans, fontSize: 10.5, color: c.muted, marginTop: 2 }}>Write</Text>
      </View>
      {routes.slice(3).map(button)}
    </View>
  );
}

export default function TabsLayout() {
  const { c } = useTheme();
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ header: () => <AppHeader />, sceneStyle: { backgroundColor: c.paper } }}>
      <Tabs.Screen name="feed" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="clips" />
      <Tabs.Screen name="circles" />
      <Tabs.Screen name="me" />
    </Tabs>
  );
}
