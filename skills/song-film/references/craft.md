# What we learned

These rules come from the release film of [Dost](https://github.com/SayanNnd/Dost), a voice assistant: 2 minutes 20 seconds, 11 languages, one pop song. It took four versions. Most rules here are a fault that somebody saw in an earlier version. [The film](https://youtu.be/Reb--sxGWyQ).

## The song

- Take the idea of the film from the words of the song. The song said "Yes, and?", so each task ended with "And?", and the next task began.
- Count in bars, not in seconds. Write each time as a beat. Then you can move a scene, and all of it stays on the song.
- A word that must meet the beat needs three things: the loud part of the word on the first beat of a bar, half a beat of silence before it, and a drum with it. `hit: true` does all three. Without the silence, nobody hears that it is on the beat.
- An echo after such a word sounds like a fault. Leave it out, in the sound and in the picture.
- Under a voice, only the range of the singer goes down. The bass and the hats stay, so the film does not lose its beat.
- Give the song one place alone: 8 bars or more with no voice.
- For a joke, stop the song. Start it again on the last word.

## Time

- The first plan is always too fast. A task needs time for four steps: the user speaks, the thing appears, it is done, a short rest.
- A line of speech needs its natural speed. Do not make a voice faster to save a scene. Make the scene longer.
- A large word stands for one beat or more after it has arrived. An end card stands for two seconds or more.
- Change the size of what happens. After three loud scenes, one quiet scene.

## The picture

- One frame has two or three strong colours, and the next scene has other ones.
- Let large letters leave the frame on purpose, at the start or in a cut. Do not let words leave it by accident: use `shout`.
- Letters made from shapes must still look like letters. If one person asks "which letter is this?", draw it again. Cut the ends of S straight.
- All large words move on the beat: a jump on `kick(b)`, a small turn. For a sleepy or sad moment, make the move smaller and slower. A strong wobble at the wrong time looks like a fault.
- Real screens beat drawn ones. Take pictures of the product in 2x size, move over them like a camera, and show the pointer. Use sample data, never the data of a person.

## Languages

- Write what a friend says, not a translation. Ask somebody who speaks the language to read each line.
- Letters of Indian scripts join. When each letter moves alone, parts are cut off and signs fall from their letters. Move whole words.
- Each script needs a font that has it. A missing font gives empty boxes or a thin system font: look at each script on the sheet.
- Show the name of the language or the meaning in English under the line.

## Voices

- Make three or more takes of a short word and take the best. Short words ("And?", "Yes!") are the most difficult ones for a computer voice.
- Let a speech recogniser read each file. If it does not understand the line, people will not either.
- Keys for a voice service stay in the environment. Do not write them into the film or a log.

## Covers

- A thumbnail is not a frame of the film. One shape, one character, one word, one name. At the size of a stamp, the word must still be readable.
- A reel cover has 1080 x 1920, but the profile shows only the middle, 1080 x 1440. Keep all words there.

## A small silent version

A README plays a WebP by itself, but not an MP4. Cut 20 to 25 seconds and keep it below 10 MB:

```sh
ffmpeg -ss 8 -t 22 -i acme/film.mp4 -an -vf "fps=20,scale=800:-2:flags=lanczos" -c:v libwebp_anim -quality 70 -loop 0 acme/short.webp
```
