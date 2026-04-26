import { useState, useRef, useEffect, useCallback } from "react";
import { useParams, Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetClass, 
  useListClassStudents, 
  useListPosts, 
  useCreatePost,
  useRegisterStudentEmbedding,
  useStartSession,
  useCloseSession,
  useGetClassEmbeddings,
  useGetSession,
  useMarkAttendance,
  useGetConfig,
  getGetClassQueryKey,
  getListClassStudentsQueryKey,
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
import { loadModels, detectFaceDescriptor, detectAllDescriptors, cosineSimilarity, euclideanDistanceToSimilarity } from "@/lib/face";

const postSchema = z.object({
  content: z.string().min(1, "Post cannot be empty"),
});

export default function TeacherClassWorkspace() {
  const params = useParams();
  const classId = parseInt(params.id || "0");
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
          <TabsContent value="attendance" className="h-full">
            <AttendanceTab classId={classId} activeSessionId={classDetail?.activeSessionId || null} />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}

function StreamTab({ classId }: { classId: number }) {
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

function PeopleTab({ classId }: { classId: number }) {
  const { data: students, isLoading } = useListClassStudents(classId, { query: { enabled: !!classId, queryKey: getListClassStudentsQueryKey(classId) } });
  const [selectedStudent, setSelectedStudent] = useState<number | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  
  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-8">
      <div className="flex justify-between items-end border-b pb-2">
        <h2 className="text-2xl font-semibold text-primary">Class Roster</h2>
        <span className="text-muted-foreground">{students?.length || 0} students</span>
      </div>

      <div className="space-y-2">
        {isLoading ? (
          <Skeleton className="h-16 w-full" />
        ) : students?.map((student) => (
          <div key={student.id} className="flex items-center justify-between p-4 rounded-lg border bg-card hover:bg-accent/50 transition-colors">
            <div className="flex items-center gap-4">
              <Avatar>
                <AvatarFallback>{student.name.charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div>
                <p className="font-medium">{student.name}</p>
                <p className="text-sm text-muted-foreground">Roll: {student.rollNumber}</p>
              </div>
            </div>
            <div>
              {student.hasEmbedding ? (
                <Badge variant="secondary" className="bg-green-100 text-green-800 hover:bg-green-100 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-900">
                  <CheckCircle2 className="w-3 h-3 mr-1" /> Face Registered
                </Badge>
              ) : (
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => {
                    setSelectedStudent(student.id);
                    setIsCameraOpen(true);
                  }}
                >
                  <Camera className="w-4 h-4 mr-2" />
                  Register Face
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <RegisterFaceModal 
        isOpen={isCameraOpen} 
        onClose={() => { setIsCameraOpen(false); setSelectedStudent(null); }} 
        studentId={selectedStudent}
        studentName={students?.find(s => s.id === selectedStudent)?.name || ""}
      />
    </div>
  );
}

function RegisterFaceModal({ isOpen, onClose, studentId, studentName }: { isOpen: boolean, onClose: () => void, studentId: number | null, studentName: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<"loading-models" | "ready" | "capturing" | "success" | "error">("loading-models");
  const [errorMsg, setErrorMsg] = useState("");
  const registerEmbedding = useRegisterStudentEmbedding();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  useEffect(() => {
    if (isOpen) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [isOpen]);

  const startCamera = async () => {
    setStatus("loading-models");
    try {
      await loadModels();
      const mediaStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      setStatus("ready");
    } catch (err: any) {
      console.error("Camera error:", err);
      setStatus("error");
      if (err.name === 'NotAllowedError') setErrorMsg("Camera permission denied. Please allow camera access.");
      else if (err.name === 'NotFoundError') setErrorMsg("No camera found on this device.");
      else if (err.name === 'NotReadableError') setErrorMsg("Camera is in use by another application.");
      else setErrorMsg("Could not access camera. Ensure you are on HTTPS or localhost.");
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  };

  const captureFace = async () => {
    if (!videoRef.current || !studentId) return;
    
    setStatus("capturing");
    try {
      const descriptor = await detectFaceDescriptor(videoRef.current);
      
      if (!descriptor) {
        setStatus("error");
        setErrorMsg("No face detected. Please look straight into the camera and ensure good lighting.");
        setTimeout(() => setStatus("ready"), 3000);
        return;
      }

      registerEmbedding.mutate({ 
        id: studentId, 
        data: { embedding: Array.from(descriptor) } 
      }, {
        onSuccess: () => {
          setStatus("success");
          queryClient.invalidateQueries({ queryKey: getListClassStudentsQueryKey(1) }); // will invalidate all args usually if handled right, but specifically need to trigger refetch
          toast({ title: "Face registered successfully" });
          setTimeout(() => onClose(), 1500);
        },
        onError: (err: any) => {
          setStatus("error");
          setErrorMsg(err.message || "Failed to save face data.");
          setTimeout(() => setStatus("ready"), 3000);
        }
      });
      
    } catch (err) {
      console.error("Capture error:", err);
      setStatus("error");
      setErrorMsg("Error processing face. Please try again.");
      setTimeout(() => setStatus("ready"), 3000);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Register Face: {studentName}</DialogTitle>
          <DialogDescription>Look directly at the camera in a well-lit area.</DialogDescription>
        </DialogHeader>
        
        <div className="relative aspect-video bg-muted rounded-md overflow-hidden flex items-center justify-center border">
          {status === "loading-models" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 z-10">
              <Loader2 className="w-8 h-8 animate-spin text-primary mb-2" />
              <p className="text-sm font-medium">Loading AI models...</p>
            </div>
          )}
          
          {status === "error" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/90 z-10 p-6 text-center">
              <div className="bg-destructive/10 p-3 rounded-full mb-3">
                <Camera className="w-6 h-6 text-destructive" />
              </div>
              <p className="text-sm font-medium text-destructive">{errorMsg}</p>
              <Button variant="outline" size="sm" className="mt-4" onClick={startCamera}>Try Again</Button>
            </div>
          )}

          {status === "success" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-green-50/90 dark:bg-green-950/90 z-10">
              <CheckCircle2 className="w-12 h-12 text-green-600 mb-2" />
              <p className="font-medium text-green-800 dark:text-green-300">Face captured successfully!</p>
            </div>
          )}

          <video 
            ref={videoRef} 
            autoPlay 
            playsInline 
            muted 
            className="w-full h-full object-cover"
            style={{ transform: "scaleX(-1)" }} // mirror
          />
          
          {/* Face guide overlay */}
          <div className="absolute inset-0 border-[3px] border-dashed border-white/40 m-8 rounded-[100%] pointer-events-none" />
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2 mt-4">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button 
            onClick={captureFace} 
            disabled={status !== "ready"}
            className="w-full sm:w-auto"
          >
            {status === "capturing" || registerEmbedding.isPending ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Processing...</>
            ) : (
              <><Camera className="w-4 h-4 mr-2" /> Capture Face</>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AttendanceTab({ classId, activeSessionId }: { classId: number, activeSessionId: number | null }) {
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

function ActiveSessionView({ classId, sessionId }: { classId: number, sessionId: number }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [modelsReady, setModelsReady] = useState(false);
  const [isManualMode, setIsManualMode] = useState(false);
  const loopRef = useRef<number | undefined>(undefined);
  const [markedIdsPulse, setMarkedIdsPulse] = useState<Set<number>>(new Set());

  // Data fetching
  const { data: config } = useGetConfig();
  const { data: embeddingsData } = useGetClassEmbeddings(classId, { query: { enabled: !!classId, queryKey: getGetClassEmbeddingsQueryKey(classId) } });
  const { data: students } = useListClassStudents(classId, { query: { enabled: !!classId, queryKey: getListClassStudentsQueryKey(classId) } });
  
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
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      setIsCameraActive(true);
      // Start detection loop once playing
    } catch (err: any) {
      console.error("Camera error:", err);
      setIsCameraActive(false);
      if (err.name === 'NotAllowedError') setCameraError("Camera permission denied.");
      else if (err.name === 'NotFoundError') setCameraError("No camera found.");
      else if (err.name === 'NotReadableError') setCameraError("Camera is in use by another app.");
      else setCameraError("Could not access camera.");
    }
  };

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
      const markedThisFrame = new Set<number>();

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
                }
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
  };

  const handleManualToggle = (studentId: number, isPresent: boolean) => {
    if (isPresent) {
      markAttendance.mutate({ id: sessionId, data: { studentId, confidence: 1.0 } }, {
        onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetSessionQueryKey(sessionId) })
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
               <video 
                 ref={videoRef} 
                 autoPlay 
                 playsInline 
                 muted 
                 onPlay={handleVideoPlay}
                 className="w-full h-full object-contain"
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

    </div>
  );
}
