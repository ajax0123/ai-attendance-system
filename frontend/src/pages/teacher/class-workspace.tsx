import { useState, useRef, useEffect, useCallback } from "react";
import { useParams, Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetClass, 
  useListClassStudents, 
  useListClassSessions,
  useListPosts, 
  useCreatePost,
  useStartSession,
  useCloseSession,
  useGetClassEmbeddings,
  useGetSession,
  useMarkAttendance,
  useGetConfig,
  getGetClassQueryKey,
  getListClassStudentsQueryKey,
  getListClassSessionsQueryKey,
  getListPostsQueryKey,
  getGetClassEmbeddingsQueryKey,
  getGetSessionQueryKey
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { 
  Loader2, ArrowLeft, Camera, Send, MessageSquare, 
  Users, CheckCircle2, UserPlus, StopCircle, PlayCircle, Settings
} from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";

// Face recognition imports
import { loadModels, detectAllDescriptors, cosineSimilarity, euclideanDistanceToSimilarity } from "@/lib/face";

const postSchema = z.object({
  content: z.string().min(1, "Post cannot be empty"),
});

export default function TeacherClassWorkspace() {
  const params = useParams();
  const classId = params.id || "";
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: classDetail, isLoading: classLoading } = useGetClass(classId, { query: { enabled: !!classId, queryKey: getGetClassQueryKey(classId) } });
  
  return (
    <div className="space-y-6 h-[calc(100vh-100px)] flex flex-col">
      {classLoading ? (
        <Skeleton className="h-20 w-full" />
      ) : classDetail ? (
        <div className="flex items-center gap-4 flex-none">
          <Link href="/teacher">
            <Button variant="ghost" size="icon"><ArrowLeft className="w-4 h-4" /></Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{classDetail.name}</h1>
            <p className="text-muted-foreground">{classDetail.subject} • {classDetail.studentCount} Students</p>
          </div>
        </div>
      ) : null}

      <Tabs defaultValue="stream" className="flex-1 flex flex-col overflow-hidden">
        <TabsList className="w-full max-w-md mx-auto grid grid-cols-3 flex-none">
          <TabsTrigger value="stream">Stream</TabsTrigger>
          <TabsTrigger value="people">People</TabsTrigger>
          <TabsTrigger value="attendance">Attendance</TabsTrigger>
        </TabsList>
        
        <div className="flex-1 mt-4 overflow-hidden">
          <TabsContent value="stream" className="h-full overflow-y-auto">
            <StreamTab classId={classId} />
          </TabsContent>
          <TabsContent value="people" className="h-full overflow-y-auto">
            <PeopleTab classId={classId} />
          </TabsContent>
          <TabsContent value="attendance" className="h-full overflow-y-auto pr-1">
            <AttendanceTab classId={classId} activeSessionId={classDetail?.activeSessionId || null} />
            <div className="mt-6">
              <h2 className="text-lg font-semibold mb-2">Past Sessions</h2>
              <AttendanceHistory classId={classId} />
            </div>
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}

function StreamTab({ classId }: { classId: string }) {
  const { data: posts, isLoading } = useListPosts(classId, { query: { enabled: !!classId, queryKey: getListPostsQueryKey(classId) } });
  const createPost = useCreatePost();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const form = useForm<z.infer<typeof postSchema>>({
    resolver: zodResolver(postSchema),
    defaultValues: { content: "" },
  });

  const onSubmit = (data: z.infer<typeof postSchema>) => {
    createPost.mutate({ id: classId, data }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListPostsQueryKey(classId) });
        form.reset();
      },
      onError: (error: any) => {
        toast({ variant: "destructive", title: "Error posting", description: error?.message });
      }
    });
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-8">
      <Card>
        <CardContent className="pt-6">
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="flex gap-4">
              <Avatar className="w-10 h-10 border">
                <AvatarFallback>Me</AvatarFallback>
              </Avatar>
              <Textarea 
                placeholder="Announce something to your class..." 
                className="resize-none min-h-[100px]"
                {...form.register("content")}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={createPost.isPending || !form.formState.isDirty}>
                {createPost.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                Post
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <Card key={i}><CardContent className="p-6"><Skeleton className="h-4 w-1/4 mb-4" /><Skeleton className="h-4 w-full" /></CardContent></Card>
          ))
        ) : posts?.length === 0 ? (
          <div className="text-center p-12 border rounded-lg bg-card/50 text-muted-foreground">
            <MessageSquare className="w-12 h-12 mx-auto mb-4 opacity-20" />
            <h3 className="text-lg font-medium text-foreground">No posts yet</h3>
            <p>Share news, materials, or updates with your class.</p>
          </div>
        ) : (
          posts?.map((post) => (
            <Card key={post.id}>
              <CardHeader className="flex flex-row items-center gap-4 pb-2">
                <Avatar className="w-10 h-10 border">
                  <AvatarFallback>{post.authorName.charAt(0).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div>
                  <CardTitle className="text-base">{post.authorName}</CardTitle>
                  <CardDescription>{format(new Date(post.createdAt), "MMM d, h:mm a")}</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap">{post.content}</p>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

function PeopleTab({ classId }: { classId: string }) {
  const { data: students, isLoading } = useListClassStudents(classId, { query: { enabled: !!classId, queryKey: getListClassStudentsQueryKey(classId), refetchInterval: 5000, refetchOnWindowFocus: true } });
  
  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-8">
      <div className="flex justify-between items-end border-b pb-2">
        <h2 className="text-2xl font-semibold text-primary"></h2>
        <span className="text-muted-foreground">{students?.length || 0} students</span>
      </div>

      <div className="space-y-2">
        {isLoading ? (
          <Skeleton className="h-16 w-full" />
        ) : students?.map((student) => (
          <div key={student.id} className="grid grid-cols-1 gap-4 p-4 rounded-lg border bg-card hover:bg-accent/50 transition-colors sm:grid-cols-[minmax(0,1.4fr)_minmax(120px,0.7fr)_auto] sm:items-center">
            <div className="flex items-center gap-4 min-w-0">
              <Avatar>
                <AvatarFallback>{student.name.charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="font-medium">{student.name}</p>
                <p className="text-sm text-muted-foreground">Roll: {student.rollNumber}</p>
              </div>
            </div>
            <div className="flex items-center justify-start sm:justify-center">
              <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
                <span className="text-muted-foreground">Lectures attended:</span>
                <span className="ml-2 font-semibold text-foreground">
                  {student.attendedLectures}/{student.totalLectures}
                </span>
              </div>
            </div>
            <div className="flex justify-start sm:justify-end">
              {student.hasEmbedding ? (
                <Badge variant="secondary" className="bg-green-100 text-green-800 hover:bg-green-100 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-900">
                  <CheckCircle2 className="w-3 h-3 mr-1" /> Face Registered
                </Badge>
              ) : (
                <Badge variant="outline">Face Not Registered</Badge>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AttendanceTab({ classId, activeSessionId }: { classId: string, activeSessionId: string | null }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const startSession = useStartSession();
  
  const handleStartSession = () => {
    startSession.mutate({ id: classId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetClassQueryKey(classId) });
        toast({ title: "Attendance session started" });
      },
      onError: (err: any) => {
        if (err.status === 409) {
          // Already active session
          toast({ title: "Session resumed", description: "Already an active session today. Resumed." });
          queryClient.invalidateQueries({ queryKey: getGetClassQueryKey(classId) });
        } else {
          toast({ variant: "destructive", title: "Failed to start session", description: err.message });
        }
      }
    });
  };

  if (!activeSessionId) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-card/30 rounded-lg border border-dashed">
        <div className="bg-primary/10 p-4 rounded-full mb-4">
          <Camera className="w-12 h-12 text-primary" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight mb-2">Live AI Attendance</h2>
        <p className="text-muted-foreground max-w-md mb-8">
          Start a session to use your device's camera to automatically recognize and mark students present in real-time.
        </p>
        <Button size="lg" onClick={handleStartSession} disabled={startSession.isPending}>
          {startSession.isPending ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <PlayCircle className="w-5 h-5 mr-2" />}
          Start New Session
        </Button>
      </div>
    );
  }

  return <ActiveSessionView classId={classId} sessionId={activeSessionId} />;
}

  function AttendanceHistory({ classId }: { classId: string }) {
    const { data: sessions, isLoading, error, refetch, isFetching } = useListClassSessions(classId, { query: { enabled: !!classId, queryKey: getListClassSessionsQueryKey(classId) } });
    const [selectedSession, setSelectedSession] = useState<string | null>(null);

    if (isLoading) return <div className="p-4">Loading attendance history...</div>;
    if (error) {
      const err = error as any;
      const detail = err?.response?.data?.message || err?.response?.data?.error || err?.message || "Unknown error";
      return (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="p-4 text-sm text-destructive space-y-3">
            <p className="font-medium">Failed to load attendance history.</p>
            <p className="break-words">{String(detail)}</p>
            <div>
              <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
                {isFetching ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                Retry
              </Button>
            </div>
          </CardContent>
        </Card>
      );
    }
    if (!sessions || sessions.length === 0) {
      return <div className="p-4 text-muted-foreground">No past attendance sessions found for this class yet.</div>;
    }

    return (
      <div className="space-y-4 p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sessions.map(s => (
            <Card key={s.id} onClick={() => setSelectedSession(s.id)} className="cursor-pointer hover:shadow">
              <CardHeader>
                <CardTitle>{format(new Date(s.startedAt), "PPpp")}</CardTitle>
                <CardDescription>{s.className} • {s.markedCount}/{s.totalStudents} present</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2">
                  <Badge>{s.status}</Badge>
                  {s.closedAt ? <span className="text-sm text-muted-foreground">Closed</span> : <span className="text-sm text-foreground">Open</span>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {selectedSession && (
          <SessionDetailModal sessionId={selectedSession} onClose={() => setSelectedSession(null)} classId={classId} />
        )}
      </div>
    );
  }

  function SessionDetailModal({ sessionId, onClose, classId }: { sessionId: string; onClose: () => void; classId: string }) {
    const { data, isLoading } = useGetSession(sessionId, { query: { enabled: !!sessionId, queryKey: getGetSessionQueryKey(sessionId) } });
    const { data: students } = useListClassStudents(classId, { query: { enabled: !!classId, queryKey: getListClassStudentsQueryKey(classId) } });

    if (isLoading) return (
      <Dialog open onOpenChange={onClose}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Session details</DialogTitle>
          </DialogHeader>
          <DialogDescription>Loading...</DialogDescription>
        </DialogContent>
      </Dialog>
    );

    const presentIds = new Set(data?.records.map(r => r.studentId));
    const present = data?.records ?? [];
    const absent = (students ?? []).filter(s => !presentIds.has(s.id));

    return (
      <Dialog open onOpenChange={onClose}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Session - {format(new Date(data!.session.startedAt), "PPpp")}</DialogTitle>
            <DialogDescription>{data!.session.className} — {data!.session.markedCount}/{data!.session.totalStudents} present</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4">
            <div>
              <h3 className="font-semibold mb-2">Present</h3>
              <ScrollArea className="h-80">
                <div className="space-y-2">
                  {present.map(r => (
                    <div key={r.id} className="flex items-center gap-3">
                      <Avatar className="w-8 h-8"><AvatarFallback>{r.rollNumber || r.studentName.charAt(0)}</AvatarFallback></Avatar>
                      <div>
                        <div className="font-medium">{r.studentName}</div>
                        <div className="text-sm text-muted-foreground">Roll {r.rollNumber} • {format(new Date(r.markedAt), "p")}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>
            <div>
              <h3 className="font-semibold mb-2">Absent</h3>
              <ScrollArea className="h-80">
                <div className="space-y-2">
                  {absent.map(s => (
                    <div key={s.id} className="flex items-center gap-3">
                      <Avatar className="w-8 h-8"><AvatarFallback>{s.rollNumber || s.name.charAt(0)}</AvatarFallback></Avatar>
                      <div>
                        <div className="font-medium">{s.name}</div>
                        <div className="text-sm text-muted-foreground">Roll {s.rollNumber}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

function ActiveSessionView({ classId, sessionId }: { classId: string, sessionId: string }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [videoMeta, setVideoMeta] = useState<{readyState?: number; width?: number; height?: number; tracks?: number}>({});
  const [snapshotDataUrl, setSnapshotDataUrl] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [modelsReady, setModelsReady] = useState(false);
  const [isManualMode, setIsManualMode] = useState(false);
  const loopRef = useRef<number | undefined>(undefined);
  const [markedIdsPulse, setMarkedIdsPulse] = useState<Set<string>>(new Set());

  // Data fetching
  const { data: config } = useGetConfig();
  const { data: embeddingsData } = useGetClassEmbeddings(classId, { query: { enabled: !!classId, queryKey: getGetClassEmbeddingsQueryKey(classId) } });
  const { data: students } = useListClassStudents(classId, { query: { enabled: !!classId, queryKey: getListClassStudentsQueryKey(classId), refetchInterval: 5000, refetchOnWindowFocus: true } });
  
  // Poll session data every 1.5s
  const { data: sessionData } = useGetSession(sessionId, { 
    query: { 
      refetchInterval: 1500, 
      enabled: !!sessionId, 
      queryKey: getGetSessionQueryKey(sessionId) 
    } 
  });

  const markAttendance = useMarkAttendance();
  const closeSession = useCloseSession();
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);

  // Setup camera devices
  useEffect(() => {
    navigator.mediaDevices.enumerateDevices().then(devices => {
      const videoDevices = devices.filter(d => d.kind === 'videoinput');
      setDevices(videoDevices);
      if (videoDevices.length > 0 && !selectedDeviceId) {
        setSelectedDeviceId(videoDevices[0].deviceId);
      }
    });
    
    // Pre-load models
    loadModels().then(() => setModelsReady(true)).catch(err => {
      console.error("Model load error", err);
      setCameraError("Failed to load AI models.");
    });

    return () => {
      stopCamera();
      if (loopRef.current) cancelAnimationFrame(loopRef.current);
    };
  }, []);

  const startCamera = async () => {
    setCameraError("");
    try {
      const constraints: MediaStreamConstraints = {
        video: selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : { facingMode: "user" }
      };
      const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      setStream(mediaStream);
      console.debug('mediaStream tracks', mediaStream.getTracks().map(t => ({kind: t.kind, id: t.id, enabled: t.enabled})));
      const t = mediaStream.getVideoTracks()[0];
      if (t && 'getSettings' in t) {
        try { console.debug('video track settings', t.getSettings()); } catch(e) { console.debug('getSettings failed', e); }
      }
      setIsCameraActive(true);
    } catch (err: any) {
      console.error("Camera error:", err);
      setIsCameraActive(false);
      if (err.name === 'NotAllowedError') setCameraError("Camera permission denied.");
      else if (err.name === 'NotFoundError') setCameraError("No camera found.");
      else if (err.name === 'NotReadableError') setCameraError("Camera is in use by another app.");
      else setCameraError("Could not access camera.");
    }
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !isCameraActive || !stream) return;

    if (video.srcObject !== stream) {
      video.srcObject = stream;
      console.debug('attached stream to video element');
    }

    const attemptPlay = async () => {
      try {
        await video.play();
        console.debug('video.play() succeeded');
      } catch (e) {
        console.debug('video.play() failed', e);
      }
    };

    attemptPlay();

    const frameCheck = window.setInterval(() => {
      if (!videoRef.current) return;
      console.debug('video frame check', {
        readyState: videoRef.current.readyState,
        width: videoRef.current.videoWidth,
        height: videoRef.current.videoHeight,
      });
    }, 1000);

    return () => {
      window.clearInterval(frameCheck);
    };
  }, [isCameraActive, stream]);

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    setIsCameraActive(false);
    if (loopRef.current) cancelAnimationFrame(loopRef.current);
  };

  const toggleCamera = () => {
    if (isCameraActive) stopCamera();
    else startCamera();
  };

  // Detection loop
  const detectionLoop = async () => {
    if (!videoRef.current || !isCameraActive || !modelsReady || !config || !embeddingsData) {
      if (isCameraActive) loopRef.current = requestAnimationFrame(detectionLoop);
      return;
    }

    try {
      const detections = await detectAllDescriptors(videoRef.current);

      const threshold = config.confidenceThreshold || 0.6;
      const markedThisFrame = new Set<string>();

      console.debug("Detection loop", { modelsReady, embeddingsCount: embeddingsData?.length, detections: detections.length, threshold });

      for (const det of detections) {
        // Find best match in embeddings
        let bestMatch = null;
        let highestSim = -1;

        for (const emb of embeddingsData) {
          const sim = cosineSimilarity(Array.from(det.descriptor), emb.embedding);
          if (sim > highestSim) {
            highestSim = sim;
            bestMatch = emb;
          }
        }

        if (bestMatch && highestSim >= threshold) {
          markedThisFrame.add(bestMatch.studentId);
          // Trigger mutation if not already marked in the current local state
          const alreadyRecorded = sessionData?.records.some(r => r.studentId === bestMatch.studentId);
          if (!alreadyRecorded) {
            console.debug("Marking attendance", { studentId: bestMatch.studentId, similarity: highestSim });
            markAttendance.mutate({ id: sessionId, data: { studentId: bestMatch.studentId, confidence: highestSim } }, {
              onSuccess: (res) => {
                if (res.alreadyMarked) {
                  // Pulse duplicate
                  setMarkedIdsPulse(prev => new Set(prev).add(bestMatch.studentId));
                  setTimeout(() => {
                    setMarkedIdsPulse(prev => {
                      const next = new Set(prev);
                      next.delete(bestMatch.studentId);
                      return next;
                    });
                  }, 1000);
                } else {
                  // Refresh instantly
                  queryClient.invalidateQueries({ queryKey: getGetSessionQueryKey(sessionId) });
                  queryClient.invalidateQueries({ queryKey: getListClassStudentsQueryKey(classId) });
                }
              },
              onError: (e: any) => {
                console.error("markAttendance error", e);
              }
            });
          }
        }
      }
    } catch (err) {
      console.error("Detection loop error", err);
    }

    // Schedule next frame based on config (approx)
    setTimeout(() => {
      if (isCameraActive) loopRef.current = requestAnimationFrame(detectionLoop);
    }, config?.frameIntervalMs || 400);
  };

  // Attach loop once video starts
  const handleVideoPlay = () => {
    if (loopRef.current) cancelAnimationFrame(loopRef.current);
    loopRef.current = requestAnimationFrame(detectionLoop);
    const video = videoRef.current;
    if (video) {
      setVideoMeta(prev => ({...prev, readyState: video.readyState, width: video.videoWidth, height: video.videoHeight}));
      console.debug('video play event', { readyState: video.readyState, width: video.videoWidth, height: video.videoHeight });
    }
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (video) {
      setVideoMeta(prev => ({...prev, width: video.videoWidth, height: video.videoHeight, readyState: video.readyState }));
      console.debug('loadedmetadata', { w: video.videoWidth, h: video.videoHeight, readyState: video.readyState });
    }
  };

  const takeSnapshot = async () => {
    if (!videoRef.current) return;
    if (!canvasRef.current) canvasRef.current = document.createElement('canvas');
    const c = canvasRef.current;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    // Wait until video has some data (readyState >= 2) with a few retries
    const maxRetries = 6;
    let attempt = 0;
    while (attempt < maxRetries && videoRef.current && videoRef.current.readyState < 2) {
      await new Promise(r => setTimeout(r, 200));
      attempt++;
    }

    const w = videoRef.current?.videoWidth || videoRef.current?.clientWidth || 640;
    const h = videoRef.current?.videoHeight || videoRef.current?.clientHeight || 480;
    c.width = w;
    c.height = h;

    try {
      ctx.drawImage(videoRef.current as HTMLVideoElement, 0, 0, w, h);
      const data = c.toDataURL('image/png');
      // If drawing produced a very small string, consider it a failure
      if (!data || data.length < 1000) {
        console.warn('snapshot appears empty, data length:', data?.length);
        setSnapshotDataUrl(null);
      } else {
        setSnapshotDataUrl(data);
        console.debug('snapshot taken', { w, h, dataLength: data.length });
      }
    } catch (e) {
      console.error('snapshot failed', e);
      setSnapshotDataUrl(null);
    }
  };

  const handleManualToggle = (studentId: string, isPresent: boolean) => {
    if (isPresent) {
      markAttendance.mutate({ id: sessionId, data: { studentId, confidence: 1.0 } }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetSessionQueryKey(sessionId) });
          queryClient.invalidateQueries({ queryKey: getListClassStudentsQueryKey(classId) });
        }
      });
    }
  };

  const handleCloseSession = () => {
    closeSession.mutate({ id: sessionId }, {
      onSuccess: () => {
        stopCamera();
        setIsSummaryOpen(true);
        queryClient.invalidateQueries({ queryKey: getGetClassQueryKey(classId) });
      }
    });
  };

  // Derive stats
  const totalStudents = students?.length || 0;
  const markedStudentsCount = sessionData?.session.markedCount || 0;
  const progress = totalStudents > 0 ? (markedStudentsCount / totalStudents) * 100 : 0;

  return (
    <div className="h-full flex flex-col md:flex-row gap-4">
      {/* Left panel: Camera */}
      <div className="flex-1 flex flex-col bg-card border rounded-lg overflow-hidden">
        <div className="p-3 border-b flex justify-between items-center bg-muted/30">
          <div className="flex items-center gap-2">
            <div className={`w-3 h-3 rounded-full ${isCameraActive ? 'bg-red-500 animate-pulse' : 'bg-muted-foreground'}`} />
            <span className="font-medium text-sm">Live Camera</span>
          </div>
          <div className="flex items-center gap-2">
            {devices.length > 1 && (
              <Select value={selectedDeviceId} onValueChange={(val) => {
                setSelectedDeviceId(val);
                if (isCameraActive) {
                  stopCamera();
                  setTimeout(startCamera, 100);
                }
              }}>
                <SelectTrigger className="w-[180px] h-8 text-xs">
                  <SelectValue placeholder="Select Camera" />
                </SelectTrigger>
                <SelectContent>
                  {devices.map(d => (
                    <SelectItem key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${d.deviceId.substring(0,5)}`}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button size="sm" variant={isCameraActive ? "destructive" : "default"} onClick={toggleCamera}>
              {isCameraActive ? <><StopCircle className="w-4 h-4 mr-2"/> Stop</> : <><PlayCircle className="w-4 h-4 mr-2"/> Start</>}
            </Button>
            <Button size="sm" variant="outline" onClick={takeSnapshot} disabled={!isCameraActive} title="Capture current frame">
              Snapshot
            </Button>
          </div>
        </div>
        
        <div className="flex-1 relative bg-black/90 flex items-center justify-center overflow-hidden">
          {!isCameraActive ? (
            <div className="text-center text-muted-foreground/60 flex flex-col items-center">
              <Camera className="w-16 h-16 mb-4 opacity-50" />
              <p>Camera is off</p>
            </div>
          ) : cameraError ? (
            <div className="text-center text-destructive flex flex-col items-center bg-background/90 p-6 rounded-lg m-4">
              <Camera className="w-12 h-12 mb-4" />
              <p className="font-medium">{cameraError}</p>
            </div>
          ) : (
             <>
               {!modelsReady && <div className="absolute inset-0 bg-background/80 z-10 flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>}
               {/* Debug overlay: show models + embeddings status */}
               <div className="absolute top-3 left-3 z-20 bg-black/60 text-white text-xs px-2 py-1 rounded">
                 <div>Models: {modelsReady ? 'ready' : 'loading'}</div>
                 <div>Embeddings: {embeddingsData ? embeddingsData.length : 0}</div>
                 <div>Video: {videoMeta.readyState ?? '-'} {videoMeta.width ? ` ${videoMeta.width}x${videoMeta.height}` : ''}</div>
               </div>
               <video 
                 ref={videoRef} 
                 autoPlay 
                 playsInline 
                 muted 
                 onPlay={handleVideoPlay}
                 onLoadedMetadata={handleLoadedMetadata}
                 onCanPlay={handleVideoPlay}
                 className="w-full h-full object-cover bg-transparent"
                 style={{ transform: "scaleX(-1)" }}
               />
             </>
          )}
        </div>
      </div>

      {/* Right panel: Controls & Roster */}
      <div className="w-full md:w-80 flex flex-col bg-card border rounded-lg overflow-hidden shrink-0">
        <div className="p-4 border-b space-y-4 bg-muted/10">
          <div className="flex justify-between items-center">
            <h3 className="font-semibold">Session Status</h3>
            <Button variant="outline" size="sm" onClick={handleCloseSession} disabled={closeSession.isPending}>
              End Session
            </Button>
          </div>
          
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span>Attendance</span>
              <span className="font-medium">{markedStudentsCount} / {totalStudents}</span>
            </div>
            <div className="w-full bg-secondary h-2 rounded-full overflow-hidden">
              <div className="bg-primary h-full transition-all duration-500" style={{ width: `${progress}%` }} />
            </div>
          </div>
          
          <div className="flex items-center justify-between pt-2">
            <span className="text-sm font-medium">Manual Mode</span>
            <Checkbox 
              checked={isManualMode} 
              onCheckedChange={(c) => setIsManualMode(!!c)} 
            />
          </div>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-4 space-y-2">
            {!students ? (
              <div className="space-y-2">
                {[1,2,3].map(i => <Skeleton key={i} className="h-12 w-full" />)}
              </div>
            ) : isManualMode ? (
              // Manual Mode List
              students.map(student => {
                const isMarked = sessionData?.records.some(r => r.studentId === student.id);
                return (
                  <div key={student.id} className="flex items-center justify-between p-2 rounded-md border bg-background hover:bg-accent/50">
                    <div>
                      <p className="text-sm font-medium">{student.name}</p>
                      <p className="text-xs text-muted-foreground">{student.rollNumber}</p>
                    </div>
                    <Checkbox 
                      checked={isMarked} 
                      onCheckedChange={(c) => handleManualToggle(student.id, !!c)} 
                      disabled={isMarked} // Once marked present, can't unmark in this simple flow, or we allow toggle? API only has markAttendance. Keep simple.
                    />
                  </div>
                );
              })
            ) : (
              // Live Mode List (Shows only marked students to verify)
              <>
                <div className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wider">Recently Marked</div>
                {sessionData?.records.length === 0 ? (
                  <div className="text-sm text-center text-muted-foreground py-8">
                    Waiting for faces...
                  </div>
                ) : (
                  [...(sessionData?.records || [])]
                    .sort((a,b) => new Date(b.markedAt).getTime() - new Date(a.markedAt).getTime())
                    .map(record => {
                      const isPulsing = markedIdsPulse.has(record.studentId);
                      return (
                        <div 
                          key={record.id} 
                          className={`flex items-center justify-between p-2 rounded-md border transition-all duration-300
                            ${isPulsing ? 'bg-primary/20 border-primary shadow-sm scale-105' : 'bg-background'}
                          `}
                        >
                          <div>
                            <p className="text-sm font-medium">{record.studentName}</p>
                            <p className="text-[10px] text-muted-foreground">
                              {format(new Date(record.markedAt), 'h:mm:ss a')}
                            </p>
                          </div>
                          <Badge variant={record.confidence >= 0.8 ? "default" : record.confidence >= 0.6 ? "secondary" : "outline"} className="text-[10px] px-1.5 py-0">
                            {Math.round(record.confidence * 100)}%
                          </Badge>
                        </div>
                      );
                  })
                )}
              </>
            )}
          </div>
        </ScrollArea>
      </div>

      <Dialog open={isSummaryOpen} onOpenChange={setIsSummaryOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Session Completed</DialogTitle>
            <DialogDescription>Attendance session has been closed successfully.</DialogDescription>
          </DialogHeader>
          <div className="py-6 flex flex-col items-center justify-center text-center space-y-4">
            <div className="bg-primary/10 p-6 rounded-full">
              <CheckCircle2 className="w-12 h-12 text-primary" />
            </div>
            <div>
              <div className="text-4xl font-bold">{markedStudentsCount} <span className="text-xl text-muted-foreground font-normal">/ {totalStudents}</span></div>
              <p className="text-muted-foreground mt-2">Students marked present</p>
            </div>
          </div>
          <DialogFooter>
            <Button className="w-full" onClick={() => setIsSummaryOpen(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!snapshotDataUrl} onOpenChange={(open) => { if (!open) setSnapshotDataUrl(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Snapshot</DialogTitle>
            <DialogDescription>Captured camera frame</DialogDescription>
          </DialogHeader>
          <div className="py-4">
            {snapshotDataUrl ? (
              <img src={snapshotDataUrl} alt="snapshot" className="w-full h-auto rounded" />
            ) : (
              <div className="text-center text-muted-foreground">No snapshot</div>
            )}
          </div>
          <DialogFooter>
            <Button onClick={() => setSnapshotDataUrl(null)} className="w-full">Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
