import React, { useRef, useState } from "react";
import { motion, type HTMLMotionProps } from "motion/react";

/** A normal button (type, disabled, aria-* and so on all work) that leans toward the pointer. */
type MagneticButtonProps = Omit<HTMLMotionProps<"button">, "ref" | "animate" | "transition" | "onMouseMove" | "onMouseLeave">;

export const MagneticButton: React.FC<MagneticButtonProps> = ({ children, type = "button", ...props }) => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const button = buttonRef.current;
    if (!button) return;

    const rect = button.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const x = (e.clientX - centerX) * 0.15;
    const y = (e.clientY - centerY) * 0.15;

    setPosition({ x, y });
  };

  const handleMouseLeave = () => {
    setPosition({ x: 0, y: 0 });
  };

  return (
    <motion.button
      {...props}
      type={type}
      ref={buttonRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      animate={{
        x: position.x,
        y: position.y,
      }}
      transition={{
        type: "spring",
        damping: 10,
        mass: 0.1,
        stiffness: 150,
      }}
    >
      {children}
    </motion.button>
  );
};
