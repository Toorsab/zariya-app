import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ScrollView, KeyboardAvoidingView, Platform, StyleSheet, Alert, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../context';
import { supabase } from '../../lib/supabase';
import { handleSupabaseError, logSupabaseError, getUserFriendlyMessage } from '../../utils/errors';
import { fetchPlatformSettings } from '../../lib/settings';
import { compressWithPreset, MAX_UPLOAD_BYTES } from '../../utils/imageCompression';
import { isValidLocalPhone, toE164 } from '../../utils/phone';
import { useTheme } from "../../theme/ThemeContext";
import { ErrorState, Text } from '../../components/ui';
import Card from '../../components/ui/Card';
import ThemeToggleRow from '../../components/ThemeToggleRow';
import { spacing } from '../../theme/tokens';
import OfflineBanner from '../../components/OfflineBanner';
import { useScreenTracking } from '../../hooks/useScreenTracking';
import ProfileHero from '../../components/worker/ProfileHero';
import ProfileVerificationRow from '../../components/worker/ProfileVerificationRow';
import ProfileInfoCard from '../../components/worker/ProfileInfoCard';
import ReviewsCard from '../../components/worker/ReviewsCard';
import SecurityCard from '../../components/worker/SecurityCard';
import SupportCard from '../../components/worker/SupportCard';
import AccountActionsCard from '../../components/AccountActionsCard';
import ProfileEditModal from '../../components/worker/ProfileEditModal';
import DeleteAccountModal from '../../components/DeleteAccountModal';
import { useToast } from '../../context/ToastContext';
export default function WorkerProfileScreen({
  navigation,
  route
}) {
  const {
    colors
  } = useTheme();
  const styles = createStyles(colors);
  const {
    profile,
    signOut,
    deleteAccount,
    fetchProfile
  } = useAuth();
  const {
    showToast
  } = useToast();
  const {
    reportLoaded
  } = useScreenTracking('Profile', {
    role: 'worker'
  });
  // BUG FIX (Sentry-reported crash): loadReviews/loadJobsDone/loadProfileData
  // are fired on mount and can still be in flight when the user taps Sign
  // Out — signOut() clears user/profile synchronously, which unmounts this
  // screen (navigation switches to AuthStack) before those fetches resolve.
  // Guarding every post-await setState with this ref, same pattern as
  // ChatScreen.js's isMountedRef fix earlier this session.
  const isMountedRef = useRef(true);
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Profile data state
  const [skills, setSkills] = useState([]);
  const [courses, setCourses] = useState([]);
  const [bio, setBio] = useState('');
  const [experience, setExperience] = useState('');
  const [profileDataError, setProfileDataError] = useState(null);

  // UI state
  const [photoUploading, setPhotoUploading] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState(false);
  const [whatsappNumber, setWhatsappNumber] = useState('923706325098');
  const scrollRef = useRef(null);

  // Password state
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newPass2, setNewPass2] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  // ── Combined Profile Edit Modal ──────────────────────────────────────────
  const [showProfileModal, setShowProfileModal] = useState(false);
  // Local draft state inside modal — committed to DB only on Save
  const [draftPhone, setDraftPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [draftSkills, setDraftSkills] = useState([]);
  const [draftNewSkill, setDraftNewSkill] = useState('');
  const [draftCourses, setDraftCourses] = useState([]);
  const [draftNewCourse, setDraftNewCourse] = useState('');
  const [draftNewCourseOrg, setDraftNewCourseOrg] = useState('');
  const [saving, setSaving] = useState(false);
  const loadProfileData = useCallback(async () => {
    const {
      data,
      error
    } = await supabase.from('profiles').select('bio, experience, skills, courses').eq('id', profile.id).single();
    if (!isMountedRef.current) return;
    // UX FIX: this was Alert-only with no retry path — if it failed, bio/
    // skills/courses stayed blank forever with no way to try again short of
    // leaving the screen. Now surfaced inline (see ErrorState below) instead.
    if (logSupabaseError(error, 'Profile data load karte waqt')) {
      setProfileDataError('Could not load profile details.');
      return;
    }
    setProfileDataError(null);
    if (data) {
      setSkills(data.skills || []);
      setCourses(data.courses || []);
      setBio(data.bio || '');
      setExperience(data.experience || '');
    }
  }, [profile.id]);
  const loadReviews = useCallback(async () => {
    setReviewsLoading(true);
    const {
      data,
      error
    } = await supabase.from('bookings').select('rating, rating_comment, rated_at').eq('worker_id', profile.id).not('rating', 'is', null).order('rated_at', {
      ascending: false
    }).limit(5);
    if (!isMountedRef.current) return;
    setReviewsLoading(false);
    // UX FIX: was Alert-only, and a failure looked identical to "no reviews
    // yet" — a silent failure. Now distinguished with its own error state.
    if (logSupabaseError(error, 'Reviews load karte waqt')) {
      setReviewsError(true);
      return;
    }
    setReviewsError(false);
    setReviews(data || []);
  }, [profile.id]);
  useEffect(() => {
    loadProfileData();
    loadReviews();
    fetchPlatformSettings().then(s => {
      if (isMountedRef.current && s.support_whatsapp) setWhatsappNumber(s.support_whatsapp);
    }).catch(() => {});
  }, [loadProfileData, loadReviews]);

  // Landed here from PhoneReminderSheet (WorkerHomeScreen) — open the
  // edit modal straight away instead of making them find + tap "Profile
  // Edit Karein" themselves.
  useEffect(() => {
    if (route?.params?.openPhoneEdit) {
      openProfileModal();
      navigation.setParams({
        openPhoneEdit: undefined
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.openPhoneEdit]);

  // WorkerBioScreen navigates back here with the freshly-saved value so
  // this screen doesn't need its own round-trip fetch just for one field.
  useEffect(() => {
    if (route?.params?.updatedBio !== undefined) {
      setBio(route.params.updatedBio);
      navigation.setParams({
        updatedBio: undefined
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.updatedBio]);

  // ── Open profile edit modal with current values ──────────────────────────
  const openProfileModal = () => {
    setDraftPhone(profile?.phone || '');
    setPhoneError('');
    setDraftSkills([...skills]);
    setDraftCourses([...courses]);
    setDraftNewSkill('');
    setDraftNewCourse('');
    setDraftNewCourseOrg('');
    setShowProfileModal(true);
  };

  // Add skill to draft list (not saved yet)
  const draftAddSkill = () => {
    if (!draftNewSkill.trim()) return;
    setDraftSkills(prev => [...prev, draftNewSkill.trim()]);
    setDraftNewSkill('');
  };
  const draftRemoveSkill = idx => {
    setDraftSkills(prev => prev.filter((_, i) => i !== idx));
  };

  // Add course to draft list (not saved yet)
  const draftAddCourse = () => {
    if (!draftNewCourse.trim()) return;
    setDraftCourses(prev => [...prev, {
      name: draftNewCourse.trim(),
      org: draftNewCourseOrg.trim()
    }]);
    setDraftNewCourse('');
    setDraftNewCourseOrg('');
  };
  const draftRemoveCourse = idx => {
    setDraftCourses(prev => prev.filter((_, i) => i !== idx));
  };

  // Save everything in one DB call
  const saveProfileModal = async () => {
    const trimmedPhone = draftPhone.trim();
    // Phone is OPTIONAL — same reasoning as CustomerProfileScreen.js: only
    // validate format if the worker actually typed something, otherwise
    // bio/skills/courses edits would be blocked just because phone is
    // empty (always true right after Google signup).
    if (trimmedPhone && !/^03\d{9}$/.test(trimmedPhone)) {
      setPhoneError('Phone must start with 03 and be 11 digits');
      return;
    }
    setPhoneError('');
    setSaving(true);
    try {
      const {
        error
      } = await supabase.from('profiles').update({
        phone: trimmedPhone || null,
        skills: draftSkills,
        courses: draftCourses
      }).eq('id', profile.id);
      if (error) throw error;

      // Commit to local state
      setSkills(draftSkills);
      setCourses(draftCourses);
      setShowProfileModal(false);
      await fetchProfile(profile.id); // refresh so the header/phone banner reflect the new number
    } catch (e) {
      handleSupabaseError({
        message: e?.message
      }, 'Profile save karte waqt');
    } finally {
      setSaving(false);
    }
  };

  // ── Password ─────────────────────────────────────────────────────────────
  // SECURITY FIX (parity with CustomerProfileScreen): this previously called
  // updateUser({ password: newPass }) directly with no check that the caller
  // actually knows the current password — any valid session (e.g. an
  // unattended unlocked phone) could silently change it, locking the real
  // worker out. Now re-authenticates against the current password first,
  // same pattern already used on the customer side — but keyed off phone
  // rather than email: workers log in via phone+password (LoginScreen is
  // phone-only), and a real chunk of worker profiles have no email at all
  // (Google-only workers who never added a phone are the
  // exception, so email is the fallback for those, not the primary path).
  const changePassword = async () => {
    if (!oldPass || !newPass || !newPass2) {
      Alert.alert('Error', 'Sab fields bharen');
      return;
    }
    if (newPass.length < 8) {
      Alert.alert('Error', 'Password min 8 characters');
      return;
    }
    if (newPass !== newPass2) {
      Alert.alert('Error', 'Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      let reauthError = null;
      if (profile?.phone && isValidLocalPhone(profile.phone)) {
        ({
          error: reauthError
        } = await supabase.auth.signInWithPassword({
          phone: toE164(profile.phone),
          password: oldPass
        }));
      } else if (profile?.email) {
        ({
          error: reauthError
        } = await supabase.auth.signInWithPassword({
          email: profile.email,
          password: oldPass
        }));
      } else {
        Alert.alert('Error', 'Could not verify account — phone or email not found on profile.');
        setLoading(false);
        return;
      }
      if (reauthError) {
        Alert.alert('Error', 'Old password is incorrect');
        setLoading(false);
        return;
      }
      const {
        error
      } = await supabase.auth.updateUser({
        password: newPass
      });
      if (error) throw error;
      showToast('Password updated!', 'success');
      setOldPass('');
      setNewPass('');
      setNewPass2('');
      setShowPasswordSection(false);
    } catch (e) {
      Alert.alert('Error', getUserFriendlyMessage(e));
    } finally {
      setLoading(false);
    }
  };

  // ── Profile Photo ─────────────────────────────────────────────────────────
  const changeProfilePhoto = () => {
    Alert.alert('Profile Photo', 'How would you like to add a photo?', [{
      text: '📷 Camera',
      onPress: () => pickAndUploadProfilePhoto('camera')
    }, {
      text: '🖼️ Gallery',
      onPress: () => pickAndUploadProfilePhoto('gallery')
    }, {
      text: 'Cancel',
      style: 'cancel'
    }]);
  };
  const pickAndUploadProfilePhoto = async source => {
    let result;
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Camera Permission', 'Camera access is required.');
        return;
      }
      result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7
      });
    } else {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Gallery Permission', 'Gallery access is required.');
        return;
      }
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7
      });
    }
    if (result.canceled || !result.assets?.length) return;
    const uri = result.assets[0].uri;
    setPhotoUploading(true);
    try {
      // Compress before upload
      const compressed = await compressWithPreset(uri, 'profilePhoto');
      if (compressed.size > 0 && compressed.size > MAX_UPLOAD_BYTES) {
        Alert.alert('Image Too Large', 'This image is still too large even after compression. Please try a different image.');
        return;
      }
      const response = await fetch(compressed.uri);
      const arrayBuffer = await response.arrayBuffer();
      const path = `${profile.id}/profile.webp`;
      const {
        error: uploadError
      } = await supabase.storage.from('worker-photos').upload(path, arrayBuffer, {
        contentType: 'image/webp',
        upsert: true
      });
      if (uploadError) throw uploadError;
      // CACHE FIX: the public URL for this path never changes across
      // replacements, but expo-image (see components/ui/Image.tsx) caches
      // images by URL — so without a cache-busting query param, a worker's
      // freshly replaced photo could keep showing the old cached image
      // (to themselves and to customers viewing their profile) even though
      // storage and the DB both have the new file. Appending a version
      // param and persisting THAT full URL means every consumer of
      // profiles.profile_photo_url (worker's own profile, customer-facing
      // profile) always gets a fresh cache key — no per-screen cache hacks.
      const {
        data: urlData
      } = supabase.storage.from('worker-photos').getPublicUrl(path);
      const publicUrl = urlData?.publicUrl ? `${urlData.publicUrl}?v=${Date.now()}` : null;
      const {
        error: updateError
      } = await supabase.from('profiles').update({
        profile_photo_url: publicUrl
      }).eq('id', profile.id);
      if (updateError) throw updateError;
      await fetchProfile(profile.id);
    } catch (e) {
      handleSupabaseError({
        message: e?.message
      }, 'Profile photo upload karte waqt');
    } finally {
      setPhotoUploading(false);
    }
  };
  const avgRating = reviews.length > 0 ? (reviews.reduce((s, r) => s + (r.rating || 0), 0) / reviews.length).toFixed(1) : null;

  // BUG FIX (reviews-preview-not-dedicated-screen): used to scroll down and
  // expand an inline list on this same page. Now opens a dedicated Reviews
  // screen — reviews are already loaded here, so pass them along instead
  // of re-fetching.
  const openReviews = () => {
    navigation.navigate('WorkerReviews', {
      reviews,
      avgRating
    });
  };
  return <KeyboardAvoidingView style={{
    flex: 1
  }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={scrollRef} style={styles.container} showsVerticalScrollIndicator={false} contentContainerStyle={{
      paddingBottom: 40
    }}>
        <OfflineBanner />
        <ProfileHero profile={profile} photoUploading={photoUploading} onChangePhoto={changeProfilePhoto} onEditProfile={openProfileModal} />

        <ProfileVerificationRow status={profile?.verification_status} isVerified={profile?.is_verified} onPress={() => navigation.navigate('Verification')} />

        {profileDataError ? <ErrorState fullScreen={false} message={profileDataError} onRetry={loadProfileData} /> : <ProfileInfoCard bio={bio} skills={skills} courses={courses} experience={experience} onPressBio={() => navigation.navigate('WorkerBio', {
        bio
      })} />}

        <ReviewsCard reviews={reviews} reviewsLoading={reviewsLoading} reviewsError={reviewsError} onRetry={loadReviews} avgRating={avgRating} onPress={openReviews} />

        {/* Password change only applies to accounts that actually have a
            password — i.e. the phone+password signup path. Google-OAuth
            workers (auth_provider === 'google') never set one, so showing
            this card to them is both confusing and would 500 on submit
            (signInWithPassword re-auth has nothing to match against). */}
        {profile?.auth_provider === 'phone' && <SecurityCard showPasswordSection={showPasswordSection} onTogglePasswordSection={() => setShowPasswordSection(v => !v)} oldPass={oldPass} setOldPass={setOldPass} newPass={newPass} setNewPass={setNewPass} newPass2={newPass2} setNewPass2={setNewPass2} showPass={showPass} setShowPass={setShowPass} loading={loading} onChangePassword={changePassword} onCancelPassword={() => {
        setShowPasswordSection(false);
        setOldPass('');
        setNewPass('');
        setNewPass2('');
      }} />}

        {/* CONSISTENCY FIX (worker-profile-appearance-card): Card
            variant="dark" already themes correctly now (see Card.js), but
            this was still the only "dark" card on the screen missing the
            uppercase section label that every other card here — and every
            card on CustomerProfileScreen (ACCOUNT/SUPPORT) — has. Adding it
            so Appearance reads as part of the same design system instead of
            an unlabeled, visually different block. */}
        <Card variant="dark" style={styles.appearanceCard}>
          <Text variant="label" style={styles.cardLabel}>APPEARANCE</Text>
          <ThemeToggleRow />
        </Card>

        <SupportCard whatsappNumber={whatsappNumber} />

        <AccountActionsCard onSignOut={signOut} onDeleteAccount={() => setShowDeleteModal(true)} />

        <DeleteAccountModal visible={showDeleteModal} onClose={() => setShowDeleteModal(false)} onConfirm={deleteAccount} />

        <ProfileEditModal visible={showProfileModal} onClose={() => setShowProfileModal(false)} draftPhone={draftPhone} setDraftPhone={setDraftPhone} phoneError={phoneError} draftSkills={draftSkills} draftNewSkill={draftNewSkill} setDraftNewSkill={setDraftNewSkill} onAddSkill={draftAddSkill} onRemoveSkill={draftRemoveSkill} draftCourses={draftCourses} draftNewCourse={draftNewCourse} setDraftNewCourse={setDraftNewCourse} draftNewCourseOrg={draftNewCourseOrg} setDraftNewCourseOrg={setDraftNewCourseOrg} onAddCourse={draftAddCourse} onRemoveCourse={draftRemoveCourse} saving={saving} onSave={saveProfileModal} />

      </ScrollView>
    </KeyboardAvoidingView>;
}
// THEME FIX (#Issueii): was pinned to the always-dark surface.darkBg
// token, so this whole screen stayed pitch black regardless of theme.
const createStyles = colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface.background
  },
  // Matches CustomerProfileScreen's .card / .cardLabel exactly, so the
  // Appearance section reads as part of the same design system.
  appearanceCard: {
    marginHorizontal: spacing.lg,
    marginTop: 14
  },
  cardLabel: {
    color: colors.text.muted,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: spacing.xs
  }
});