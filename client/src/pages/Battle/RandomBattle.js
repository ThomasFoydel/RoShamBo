import { Mic, MicOff, PlayArrow, Stop } from '@mui/icons-material'
import { Grid, Stack, Typography } from '@mui/material'
import soundFx from 'assets/audio/fx'
import weaponAudio from 'assets/audio/weapons'
import weaponImgs from 'assets/images/weapons'
import blueCube from 'assets/videos/loadingblue.mp4'
import axios from 'axios'
import { CTX } from 'context/Store'
import useClasses from 'customHooks/useClasses'
import useBattleMediaControls from 'customHooks/useBattleMediaControls'
import Peer from 'peerjs'
import React, { useContext, useEffect, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import Webcam from 'react-webcam'
import { playSound } from 'utils/utils'

import { detect, loadHandPoseModel } from './utils'
import Video from './Video'
import onlineBattleStyles from './onlineBattleStyles'

const styles = (theme) => onlineBattleStyles(theme, 'random')

const initRandoData = { name: '', userId: null }

const RandomBattle = ({ props: { socketRef } }) => {
  const [{ auth, user }] = useContext(CTX)
  const { token } = auth
  const { id, name } = user
  const myPeer = useRef()
  const peerActiveRef = useRef(false)
  const peerIdRef = useRef(null)
  const joinWhenReadyRef = useRef(false)
  const connectedPeerIdRef = useRef(null)
  const roomIdRef = useRef(null)
  const opponentIdRef = useRef(null)
  const myCamRef = useRef()
  const callState = useRef()
  const scrollRef = useRef()
  const blueCubeRef = useRef()
  const blueCubeStreamRef = useRef(null)
  const myStreamRef = useRef()
  const randoVideoRef = useRef()
  const socket = socketRef.current
  const classes = useClasses(styles)
  const [count, setCount] = useState(null)
  const [roomId, setRoomId] = useState(null)
  const [inPool, setInPool] = useState(false)
  const [waitingForOpponent, setWaitingForOpponent] = useState(false)
  const [messages, setMessages] = useState([])
  const [chatInput, setChatInput] = useState('')
  const [handPoseNet, setHandPoseNet] = useState(null)
  const [randoStream, setRandoStream] = useState(null)
  const [randoData, setRandoData] = useState(initRandoData)
  const [userMediaLoaded, setUserMediaLoaded] = useState(false)
  const [roundProcessing, setRoundProcessing] = useState(false)
  const roundProcessingRef = useRef(false)
  const [friendshipExists, setFriendshipExists] = useState(true)
  const [inputFlowRunning, setInputFlowRunning] = useState(false)
  const inputFlowRunningRef = useRef(false)
  const [icons, setIcons] = useState({ video: false, audio: false })

  const { toggleVideo: playStop, toggleAudio: toggleMute } = useBattleMediaControls({
    streamRef: myStreamRef,
    setIcons,
  })
  const [displaySelectMessage, setDisplaySelectMessage] = useState(false)

  const [randoChoice, setRandoChoice] = useState(null)
  const [randoHealth, setRandoHealth] = useState(100)
  const [myChoice, setMyChoice] = useState(null)
  const [myHealth, setMyHealth] = useState(100)
  const [winner, setWinner] = useState(null)

  function connectToNewUser(peerId, stream, roomId, resuming = false) {
    if (!myPeer.current || (connectedPeerIdRef.current === peerId && callState.current)) return

    const call = myPeer.current.call(peerId, stream)
    if (!call) return

    connectedPeerIdRef.current = peerId
    callState.current = call
    let streamcount = 0
    {
      call.on('stream', (userVideoStream) => {
        streamcount += 1
        if (streamcount > 1) return
        setRandoStream(userVideoStream)
        socket.emit(
          resuming ? 'randombattle-resume-connectioncomplete' : 'randombattle-connectioncomplete',
          { roomId }
        )
      })
      call.on('close', () => {
        call.removeAllListeners()
        call.close()
        if (callState.current === call) {
          callState.current = null
          connectedPeerIdRef.current = null
          randoVideoRef.current = null
        }
      })

      randoVideoRef.current = call
    }
  }

  const getBlueCubeTrack = () => {
    if (!blueCubeStreamRef.current && blueCubeRef.current) {
      blueCubeStreamRef.current = blueCubeRef.current.captureStream()
    }

    return blueCubeStreamRef.current?.getVideoTracks()[0]
  }

  useEffect(() => {
    return () => {
      blueCubeStreamRef.current?.getTracks().forEach((track) => track.stop())
      blueCubeStreamRef.current = null
    }
  }, [])

  const changeStreamTrack = async (track) => {
    return Promise.all(
      callState.current.peerConnection.getSenders().map(async (sender) => {
        if (sender.track.kind === 'video') await sender.replaceTrack(track)
      })
    )
  }

  const getRoundInput = async () => {
    setRandoChoice(null)
    setDisplaySelectMessage(true)
    if (callState.current && blueCubeRef.current) {
      const blueCubeTrack = getBlueCubeTrack()
      await changeStreamTrack(blueCubeTrack)
      setCount(10)
    } else {
      setTimeout(getRoundInput, 100)
    }
  }

  useEffect(() => {
    if (count === null) return
    if (count > 0) {
      const getHandPose = async () => {
        const myChoice = await detect(handPoseNet, myCamRef)
        if (myChoice) setMyChoice(myChoice)
        setTimeout(() => setCount((c) => c - 1), 500)
      }
      getHandPose()
    } else {
      if (!myChoice) return setCount(10)
      setTimeout(() => {
        socket.emit('randombattle-userchoice', {
          roomId,
          userChoice: myChoice,
        })
        setCount(null)
      }, 500)
    }
  }, [count])

  useEffect(() => {
    return () => {
      if (socket) {
        socket.off('randombattle-opponentinfo')
        socket.off('randombattle-roundoutcome')
        socket.off('randombattle-userconnect')
        socket.off('randombattle-pooljoined')
        socket.off('rando-left-the-building')
        socket.off('randombattle-gamebegin')
        socket.off('randombattle-game-resume')
        socket.off('rando-opponent-disconnected')
        socket.off('randombattle-message')
        socket.off('connect', handleSocketConnect)
      }
    }
  }, [])

  const handleSocketConnect = () => {
    if (peerIdRef.current) {
      socket.emit('randombattle-resume', { peerId: peerIdRef.current })
    }
  }

  const createPeer = () => {
    if (peerActiveRef.current) return

    myPeer.current = new Peer()
    peerActiveRef.current = true
    myPeer.current.on('open', (peerId) => {
      peerIdRef.current = peerId
      socket.emit('randombattle-resume', { peerId })

      if (joinWhenReadyRef.current) {
        joinWhenReadyRef.current = false
        socket.emit('join-random-pool', { peerId })
      }
    })
    myPeer.current.on('call', (call) => {
      callState.current = call
      call.answer(myStreamRef.current, { metadata: socket.id })
      call.on('stream', (callStream) => {
        setRandoStream(callStream)
      })
    })
  }

  const handleUserMedia = (stream) => {
    myStreamRef.current = stream
    async function loadHandPose() {
      const net = await loadHandPoseModel()
      setHandPoseNet(net)
    }

    loadHandPose().then(() => {
      socket.on('randombattle-pooljoined', () => {
        setInPool(true)
        setWaitingForOpponent(true)
      })
      socket.on('randombattle-userconnect', ({ roomId, rando, resuming = false }) => {
        const { userId, peerId, name } = rando
        roomIdRef.current = roomId
        opponentIdRef.current = userId
        setRoomId(roomId)
        setRandoData({ name, userId })
        setWaitingForOpponent(false)
        connectToNewUser(peerId, stream, roomId, resuming)
      })

      socket.on(
        'randombattle-opponentinfo',
        ({ rando, roomId, resuming = false, waitingForOpponent = false }) => {
          const { userId, name } = rando
          roomIdRef.current = roomId
          opponentIdRef.current = userId
          setRandoData({ name, userId })
          setRoomId(roomId)
          setWaitingForOpponent(waitingForOpponent)
          if (waitingForOpponent) setInPool(true)
        }
      )

      socket.on('randombattle-gamebegin', () => {
        if (!inputFlowRunningRef.current) {
          setWinner(null)
          setRandoHealth(100)
          setMyHealth(100)
          setMyChoice(null)
          setRandoChoice(null)
          inputFlowRunningRef.current = true
          setInputFlowRunning(true)
          setTimeout(getRoundInput, 2000)
        }
      })

      socket.on('randombattle-roundoutcome', async (outcome) => {
        if (!roundProcessingRef.current) {
          roundProcessingRef.current = true
          setRoundProcessing(true)
          const { tie, winner, loser, newState, gameOver, tieWeapon, ...roundChoices } = outcome

          setDisplaySelectMessage(false)
          if (callState.current) {
            const myStreamTrack = myStreamRef.current.getVideoTracks()[0]
            await changeStreamTrack(myStreamTrack)
          }

          if (tie) {
            playSound(soundFx.tie)
            setRandoChoice(tieWeapon)
          } else {
            const winningWeapon = weaponAudio[outcome[outcome.winner]]
            const sounds = [winningWeapon, soundFx.fightShort]
            sounds.forEach((s) => playSound(s))
            const { gameRunning, round, choices, ...health } = newState
            for (const key in health) {
              if (key === id) setMyHealth(health[key])
              else {
                setRandoChoice(roundChoices[key])
                setRandoHealth(health[key])
              }
            }
          }

          if (gameOver) {
            setTimeout(() => {
              if (winner === id) playSound(soundFx.win)
              else playSound(soundFx.lose)
              setWinner(winner)
              setTimeout(() => {
                inputFlowRunningRef.current = false
                setInputFlowRunning(false)
                roundProcessingRef.current = false
                setRoundProcessing(false)
              }, 3000)
            }, 5000)
          } else {
            setTimeout(() => {
              roundProcessingRef.current = false
              setRoundProcessing(false)
              getRoundInput()
            }, 5000)
          }
        }
      })

      socket.on('randombattle-game-resume', ({ gameState }) => {
        if (!gameState || !gameState.gameRunning) return

        const opponentId = opponentIdRef.current
        if (!opponentId) return

        const roundChoices = gameState.choices?.[gameState.round] || {}
        setWinner(null)
        setMyHealth(gameState[id] ?? 100)
        setRandoHealth(gameState[opponentId] ?? 100)
        setMyChoice(roundChoices[id] || null)
        setRandoChoice(roundChoices[opponentId] || null)
        setDisplaySelectMessage(false)
        inputFlowRunningRef.current = true
        setInputFlowRunning(true)
        roundProcessingRef.current = false
        setRoundProcessing(false)

        if (!roundChoices[id]) {
          setTimeout(() => getRoundInput(), 1000)
        }
      })

      socket.on('rando-opponent-disconnected', () => {
        setInPool(true)
        setWaitingForOpponent(true)
        setRandoStream(null)
        setCount(null)
        setDisplaySelectMessage(false)
      })

      socket.on('randombattle-message', (message) =>
        setMessages((messages) => [...messages, message])
      )

      socket.on('rando-left-the-building', () => {
        setInPool(false)
        setWaitingForOpponent(false)
        resetState()
      })

      socket.on('connect', handleSocketConnect)
      setUserMediaLoaded(true)
      createPeer()
    })
  }

  const handleReady = () => {
    if (peerIdRef.current) {
      socket.emit('join-random-pool', { peerId: peerIdRef.current })
    } else {
      joinWhenReadyRef.current = true
      createPeer()
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!chatInput) return
    socket.emit('randombattle-message', {
      name,
      roomId,
      content: chatInput,
    })
    setChatInput('')
  }

  const handleChatInput = ({ target }) => setChatInput(target.value)

  function scrollToBottom() {
    const ulElement = scrollRef.current
    const lastMessage = scrollRef.current.querySelector('li:last-child')
    if (!ulElement || !lastMessage) return
    const messageRect = lastMessage.getBoundingClientRect()
    const ulRect = ulElement.getBoundingClientRect()
    const scrollTop = messageRect.top - ulRect.top + ulElement.scrollTop
    ulElement.scrollTop = scrollTop
  }

  useEffect(() => {
    if (messages && scrollRef.current) scrollToBottom()
  }, [messages])

  const playAgain = () => {
    setWinner(null)
    socket.emit('randombattle-playagain', roomId)
  }

  useEffect(() => {
    randoData.userId &&
      axios
        .get(`/api/user/profiles/${randoData.userId}`, { headers: { 'x-auth-token': token } })
        .then(({ data: { friendship } }) => setFriendshipExists(!!friendship))
        .catch(({ response }) => toast.error(response?.data?.message))
  }, [randoData])

  const handleAddFriend = () => {
    randoData.userId &&
      axios
        .post(
          '/api/user/friendships',
          { id: randoData.userId },
          { headers: { 'x-auth-token': token } }
        )
        .then(() => setFriendshipExists(true))
        .catch(({ response }) => toast.error(response?.data?.message))
  }

  const resetState = () => {
    setCount(null)
    setWaitingForOpponent(false)
    setWinner(null)
    setRoomId(null)
    roomIdRef.current = null
    opponentIdRef.current = null
    connectedPeerIdRef.current = null
    setMessages([])
    setChatInput('')
    setMyHealth(100)
    setMyChoice(null)
    setRandoHealth(100)
    setRandoStream(null)
    setRandoChoice(null)
    roundProcessingRef.current = false
    setRoundProcessing(false)
    setFriendshipExists(true)
    inputFlowRunningRef.current = false
    setInputFlowRunning(false)
    randoVideoRef.current = null
    setRandoData(initRandoData)
  }

  const handleBackToPool = () => {
    if (randoVideoRef.current) {
      randoVideoRef.current.close()
      randoVideoRef.current.removeAllListeners()
    }
    myPeer.current.destroy()
    peerActiveRef.current = false
    peerIdRef.current = null
    connectedPeerIdRef.current = null
    callState.current = null
    joinWhenReadyRef.current = true
    socket.emit('leave-randomroom', roomId)
    resetState()
    handleReady()
  }

  return (
    <div className={classes.randomBattle}>
      <Grid container direction="column">
        <Grid item>
          <Grid container alignContent="stretch" direction="row">
            <Grid item xs={12} sm={12} md={5} lg={5}>
              <Stack className={`${classes.playerContainer} ${classes.opponentContainer}`}>
                <div className={classes.videoContainer}>
                  <Video stream={randoStream} />
                  <div
                    className={classes.iconLayer}
                    style={{
                      background: randoChoice ? 'rgba(255,255,255,0.125)' : 'rgba(255,255,255,0)',
                    }}
                  >
                    <img
                      className={classes.randoChoiceIcon}
                      alt={`rando choice: ${randoChoice}`}
                      src={weaponImgs[randoChoice || 'blank']}
                    />
                  </div>
                  {displaySelectMessage && (
                    <div className={classes.chooseMessage}>choose your weapon</div>
                  )}
                </div>
                <div className={classes.healthbarContainer}>
                  <div className={classes.healthbar} style={{ width: `${randoHealth}%` }}></div>
                  <div className={classes.playerName}>{randoData.name}</div>
                </div>
              </Stack>
            </Grid>
            <Grid item xs={12} md={2} sm={6} lg={2} className={classes.dialogSection}>
              <Stack direction="column" justifyContent="space-between" className={classes.dialog}>
                <div className={classes.dialogTop}>
                  {winner ? (
                    <div className={classes.results}>
                      <div className={classes.dialogTitle}>
                        {winner === id ? 'You' : 'Opponent'} won!
                      </div>
                      <button onClick={playAgain}>rematch</button>
                      {!friendshipExists && <button onClick={handleAddFriend}>add friend</button>}
                      <button onClick={handleBackToPool}>next user</button>
                    </div>
                  ) : (
                    <>
                      <p className={classes.dialogTitle}>RANDOM BATTLE</p>

                      {userMediaLoaded && !inPool && (
                        <button className={classes.readyBtn} onClick={handleReady}>
                          I'm ready
                        </button>
                      )}

                      {inPool && waitingForOpponent && (
                        <Typography>Waiting for opponent...</Typography>
                      )}
                    </>
                  )}
                </div>
                <div className={classes.messenger}>
                  <ul className={classes.messages} ref={scrollRef}>
                    {messages &&
                      messages.map((message, i) => (
                        <li key={i} className={classes.message}>
                          <strong>{message.name}</strong>: {message.content}
                        </li>
                      ))}
                  </ul>
                  {randoStream && roomId && (
                    <form onSubmit={handleSubmit}>
                      <input
                        type="text"
                        value={chatInput}
                        placeholder="message..."
                        onChange={handleChatInput}
                        className={classes.messageInput}
                      />
                    </form>
                  )}
                </div>
              </Stack>
            </Grid>
            <Grid item xs={12} sm={6} md={5} lg={5}>
              <Stack className={classes.playerContainer}>
                <div className={classes.videoContainer}>
                  {!userMediaLoaded && <Video />}
                  <Webcam
                    audio
                    muted
                    videoConstraints={{ width: 640, height: 480 }}
                    ref={myCamRef}
                    className={classes.myVideo}
                    onUserMedia={handleUserMedia}
                  />
                  <div
                    className={classes.iconLayer}
                    style={{
                      background: myChoice ? 'rgba(255,255,255,0.125)' : 'rgba(255,255,255,0)',
                    }}
                  >
                    <img
                      alt="randos choice"
                      className={classes.myChoiceIcon}
                      src={weaponImgs[myChoice || 'blank']}
                    />
                  </div>
                  <div className={classes.controls}>
                    <button onClick={playStop} className={classes.controlBtn}>
                      {!icons.video ? <Stop /> : <PlayArrow />}
                      <span>{!icons.video ? 'stop' : 'start'}</span>
                    </button>
                    <button className={classes.controlBtn} onClick={toggleMute}>
                      {!icons.audio ? <Mic /> : <MicOff />}
                      <span> {!icons.audio ? 'Mute' : 'Unmute'}</span>
                    </button>
                  </div>
                </div>
                <div className={classes.healthbarContainer}>
                  <div className={classes.healthbar} style={{ width: `${myHealth}%` }}></div>
                  <div className={classes.playerName}>{name}</div>
                </div>
              </Stack>
            </Grid>
          </Grid>
        </Grid>
      </Grid>
      <video
        loop
        autoPlay
        ref={blueCubeRef}
        style={{ height: '0', zIndex: '-1', position: 'absolute' }}
      >
        <source src={blueCube} type="video/mp4" />
      </video>
    </div>
  )
}

export default RandomBattle
