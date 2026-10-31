import React, { useState, useEffect } from 'react';

/**
 * Animated number counter that counts up to the target value.
 * Immediately renders target if user prefers reduced motion.
 */
export const CountUp = ({ to = 0, duration = 800, decimals = 0, suffix = '', prefix = '' }) => {
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    // Check prefers-reduced-motion
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCurrent(to);
      return;
    }

    let startTime = null;
    const startValue = 0;
    const targetValue = Number(to) || 0;

    let frameId;
    const step = (timestamp) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const val = startValue + (targetValue - startValue) * eased;

      setCurrent(val);

      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      } else {
        setCurrent(targetValue);
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [to, duration]);

  const formatted = decimals > 0 ? current.toFixed(decimals) : Math.round(current);

  return (
    <span>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

export default CountUp;
