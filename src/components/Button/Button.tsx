import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './Button.module.css';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary';
  size?: 'default' | 'small' | 'icon';
  children: ReactNode;
}

export function Button({ variant = 'primary', size = 'default', className, children, ...props }: ButtonProps) {
  const classes = [
    styles.button,
    variant === 'primary' && styles.primary,
    variant === 'secondary' && styles.secondary,
    size === 'small' && styles.small,
    size === 'icon' && styles.icon,
    className,
  ].filter(Boolean).join(' ');

  return (
    <button className={classes} {...props}>{children}</button>
  );
}
