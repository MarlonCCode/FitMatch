import clsx from 'clsx';
import { useState } from 'react';
import type { EnrichedExercise } from '../types/exercise';

/**
 * Exercise animation presentation.
 *
 * The GIF is the app's primary visual element, so it gets deliberate treatment:
 * the static thumbnail loads first and the animation swaps in once decoded, so
 * cards never flash empty. Source media is 180×180, which is the maximum the
 * dataset's media licence permits — it is upscaled with `image-rendering: auto`
 * and presented on a dark plate so the upscale reads as intentional.
 *
 * Media is © Gym visual and is attributed wherever it appears at size.
 */
export function ExerciseMedia({
  exercise,
  className,
  /** Static thumbnail only — used in dense lists to avoid dozens of animations. */
  still,
  priority,
  rounded = true,
}: {
  exercise: EnrichedExercise;
  className?: string;
  still?: boolean;
  priority?: boolean;
  rounded?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const src = still ? exercise.image : (exercise.gif ?? exercise.image);

  return (
    <div
      className={clsx('relative overflow-hidden isolate', rounded && 'rounded-xl', className)}
      style={{ backgroundColor: 'var(--media-plate)' }}
    >
      {!loaded && !failed && <div className="absolute inset-0 skeleton opacity-40" aria-hidden />}

      {src && !failed ? (
        <img
          src={src}
          alt={`Animation demonstrating ${exercise.name}`}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          style={{ filter: 'brightness(var(--media-brightness))' }}
          className={clsx(
            'relative h-full w-full object-contain transition-opacity duration-500',
            loaded ? 'opacity-100' : 'opacity-0'
          )}
        />
      ) : (
        // The dataset has media for every record, but this keeps a missing or
        // blocked file from rendering as a broken image.
        <div className="relative grid h-full w-full place-items-center text-3xl" aria-hidden>
          🏋️
        </div>
      )}
    </div>
  );
}

/**
 * The media attribution required by the dataset's NOTICE. Rendered anywhere
 * exercise media is shown at size.
 */
export function MediaAttribution({ className }: { className?: string }) {
  return (
    <p className={clsx('text-[10px] leading-tight text-faint', className)}>
      Exercise media ©{' '}
      <a
        href="https://gymvisual.com/"
        target="_blank"
        rel="noreferrer noopener"
        className="underline underline-offset-2 hover:text-[var(--color-text-muted)]"
      >
        Gym visual
      </a>
    </p>
  );
}
