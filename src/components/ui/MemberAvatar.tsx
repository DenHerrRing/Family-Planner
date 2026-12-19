import { getMemberHex } from '../../lib/constants';
import type { FamilyMember } from '../../types/models';

interface MemberAvatarProps {
  member?: Pick<FamilyMember, 'displayName' | 'color' | 'avatarEmoji'> | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showName?: boolean;
  className?: string;
}

const sizeClasses = {
  xs: 'h-6 w-6 text-xs',
  sm: 'h-8 w-8 text-sm',
  md: 'h-10 w-10 text-base',
  lg: 'h-12 w-12 text-xl',
};

export function MemberAvatar({
  member,
  size = 'md',
  showName = false,
  className = '',
}: MemberAvatarProps) {
  const hex = getMemberHex(member?.color ?? 'terracotta');
  const emoji = member?.avatarEmoji || '👤';
  const name = member?.displayName || 'Alle';

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-full font-medium select-none ${sizeClasses[size]}`}
        style={{
          backgroundColor: `${hex}22`,
          color: hex,
          boxShadow: `inset 0 0 0 1.5px ${hex}44`,
        }}
        aria-hidden="true"
      >
        {emoji}
      </span>
      {showName && (
        <span className="truncate text-sm font-medium text-ink">{name}</span>
      )}
    </span>
  );
}
