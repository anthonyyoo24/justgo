import { Toaster, toast } from 'sonner';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  NoticeCard,
  type NoticeIcon,
} from '../../components/notice/NoticeCard';
import { useNoticeBottom } from '../../components/notice/clearance';
import { useReduceMotion } from '../motion/motion';

// Toasts use the same card as the saving notice, in the same place above the
// tab bar or a screen's bottom buttons, and hide on their own.
export function ToastHost({ channel }: { channel: string }) {
  const reduceMotion = useReduceMotion();
  const insets = useSafeAreaInsets();
  const offset = {
    bottom: useNoticeBottom(),
    left: insets.left + 16,
    right: insets.right + 16,
  };
  return (
    <Toaster
      id={channel}
      position="bottom-center"
      offset={offset}
      mobileOffset={offset}
      duration={4000}
      visibleToasts={1}
      swipeDirections={['left']}
      toastOptions={{
        unstyled: true,
        style: {
          width: '100%',
          ...(reduceMotion && { transition: 'none', animation: 'none' }),
        },
      }}
    />
  );
}
function notice(icon: NoticeIcon, message: string) {
  return () => <NoticeCard icon={icon} message={message} />;
}
export function showRecoveryToast(channel: string, id: string) {
  toast.custom(notice('saved', 'Your activity is now saved.'), {
    id,
    toasterId: channel,
  });
}
export function dismissActivityToasts() {
  toast.dismiss();
}
export function showMessageToast(
  channel: string,
  message: string,
  icon: NoticeIcon = 'alert',
) {
  toast.custom(notice(icon, message), { toasterId: channel });
}
