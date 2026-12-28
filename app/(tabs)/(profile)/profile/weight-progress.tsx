import WeightProgressCard from "@/components/WeightProgressCard";
import { ProfilePage } from "@/components/profile/ProfilePage";
import { useAuth } from "@/contexts/AuthContext";

export default function WeightProgressScreen() {
  const { user } = useAuth();
  return (
    <ProfilePage title="Weight progress" subtitle="Every entry is a little more insight." back>
      {user && <WeightProgressCard key={user.username} username={user.username} hideTitle />}
    </ProfilePage>
  );
}
