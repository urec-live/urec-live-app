import ComingSoon from "@/components/ComingSoon";
import { ProfilePage } from "@/components/profile/ProfilePage";

// Settings > Training > Sessions. The session options come later.
export default function SessionSettings() {
  return <ProfilePage title="Sessions" back><ComingSoon /></ProfilePage>;
}
