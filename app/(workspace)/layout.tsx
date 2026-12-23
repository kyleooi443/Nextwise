import { AppProvider } from '@/components/app-provider';
import { AppShell } from '@/components/app-shell';
import { currentUser, authConfigured } from '@/lib/auth/server';
export const dynamic = 'force-dynamic';
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
 const user = await currentUser();
 const displayName = !user ? "Guest" : typeof user.user_metadata?.display_name === "string" ? user.user_metadata.display_name.slice(0, 80) : "My workspace";
 return <AppProvider key={user?.id ?? "guest"} userId={user?.id} canSignIn={authConfigured()} displayName={displayName}><AppShell>{children}</AppShell></AppProvider>;
}
