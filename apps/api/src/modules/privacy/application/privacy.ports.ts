import type { PreferencesPrivacyAccess } from '../../preferences/public-api';
import type { ProfileAccess } from '../../profile/public-api';
import type { WerewolfPrivacyAccess } from '../../werewolf/public-api';

/** Export fields come from their owners; Privacy does not read or write their tables. */
export interface PrivacySources {
  preferences: PreferencesPrivacyAccess;
  profile: Pick<ProfileAccess, 'get'>;
  werewolf: WerewolfPrivacyAccess;
}
