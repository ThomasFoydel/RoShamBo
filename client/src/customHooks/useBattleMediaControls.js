const useBattleMediaControls = ({ streamRef, setIcons }) => {
  const toggleVideo = () => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track) return

    track.enabled = !track.enabled
    setIcons((icons) => ({ ...icons, video: !icons.video }))
  }

  const toggleAudio = () => {
    const track = streamRef.current?.getAudioTracks()[0]
    if (!track) return

    track.enabled = !track.enabled
    setIcons((icons) => ({ ...icons, audio: !icons.audio }))
  }

  return { toggleVideo, toggleAudio }
}

export default useBattleMediaControls
