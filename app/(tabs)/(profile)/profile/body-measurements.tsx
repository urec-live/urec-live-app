import BodyMeasurementsCard from "@/components/BodyMeasurementsCard";
import { ProfilePage } from "@/components/profile/ProfilePage";
import { useAuth } from "@/contexts/AuthContext";

export default function BodyMeasurementsScreen() {
  const { user } = useAuth();
  return (
    <ProfilePage title="Body measurements" subtitle="A little context for your progress." back>
      {user && <BodyMeasurementsCard key={user.username} username={user.username} hideTitle />}
    </ProfilePage>
  );
}
