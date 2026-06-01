import { useState, useEffect, useRef } from "react";
import { useParams, Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetClass, 
  useListClassStudents, 
  useCreateStudent, 
  useDeleteStudent,
  useRegisterStudentEmbedding,
  useListTeachers,
  useAssignTeacherToClass,
  useUnassignTeacherFromClass,
  getGetClassQueryKey,
  getListClassStudentsQueryKey
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Plus, Trash2, Loader2, ArrowLeft, GraduationCap, CheckCircle2, XCircle, Camera, Users, X } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { loadModels, detectFaceDescriptor } from "@/lib/face";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const createStudentSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  rollNumber: z.string().min(1, "Roll number is required"),
});

export default function AdminClassDetail() {
  const params = useParams();
  const classId = params.id || "";
  const { data: classDetail, isLoading: classLoading } = useGetClass(classId, { query: { enabled: !!classId, queryKey: getGetClassQueryKey(classId) } });
  const { data: students, isLoading: studentsLoading } = useListClassStudents(classId, { query: { enabled: !!classId, queryKey: getListClassStudentsQueryKey(classId), refetchInterval: 5000, refetchOnWindowFocus: true } });
  const { data: teachers } = useListTeachers();
  
  const createStudent = useCreateStudent();
  const deleteStudent = useDeleteStudent();
  const assignTeacher = useAssignTeacherToClass();
  const unassignTeacher = useUnassignTeacherFromClass();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isAssignTeacherOpen, setIsAssignTeacherOpen] = useState(false);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>("");
  const [selectedStudent, setSelectedStudent] = useState<{ id: string; name: string } | null>(null);
  const [isFaceModalOpen, setIsFaceModalOpen] = useState(false);

  const form = useForm<z.infer<typeof createStudentSchema>>({
    resolver: zodResolver(createStudentSchema),
    defaultValues: { name: "", rollNumber: "" },
  });

  const onSubmit = (data: z.infer<typeof createStudentSchema>) => {
    createStudent.mutate({ id: classId, data }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListClassStudentsQueryKey(classId) });
        queryClient.invalidateQueries({ queryKey: getGetClassQueryKey(classId) });
        setIsCreateOpen(false);
        form.reset();
        toast({ title: "Student added successfully" });
      },
      onError: (error: any) => {
        toast({ variant: "destructive", title: "Error adding student", description: error?.message });
      }
    });
  };

  const handleDelete = (id: string) => {
    deleteStudent.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListClassStudentsQueryKey(classId) });
        queryClient.invalidateQueries({ queryKey: getGetClassQueryKey(classId) });
        toast({ title: "Student removed successfully" });
      },
      onError: (error: any) => {
        toast({ variant: "destructive", title: "Error removing student", description: error?.message });
      }
    });
  };

  const handleAssignTeacher = (teacherId: string) => {
    assignTeacher.mutate({ classId, teacherId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetClassQueryKey(classId) });
        setIsAssignTeacherOpen(false);
        setSelectedTeacherId("");
        toast({ title: "Teacher assigned successfully" });
      },
      onError: (error: any) => {
        toast({ variant: "destructive", title: "Error assigning teacher", description: error?.message });
      }
    });
  };

  const handleUnassignTeacher = (teacherId: string) => {
    unassignTeacher.mutate({ classId, teacherId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetClassQueryKey(classId) });
        toast({ title: "Teacher removed from class" });
      },
      onError: (error: any) => {
        toast({ variant: "destructive", title: "Error removing teacher", description: error?.message });
      }
    });
  };

  if (classLoading) {
    return <div className="space-y-6"><Skeleton className="h-10 w-1/3" /><Skeleton className="h-64 w-full" /></div>;
  }

  if (!classDetail) return <div>Class not found</div>;

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-4">
        <Link href="/admin/classes">
          <Button variant="ghost" size="icon"><ArrowLeft className="w-4 h-4" /></Button>
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold tracking-tight">{classDetail.name}</h1>
          <p className="text-muted-foreground">{classDetail.subject}</p>
        </div>
      </div>

      {/* Teachers Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2"><Users className="w-5 h-5" /> Assigned Teachers</CardTitle>
          </div>
          <Dialog open={isAssignTeacherOpen} onOpenChange={setIsAssignTeacherOpen}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus className="w-4 h-4 mr-2" /> Assign Teacher</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Assign Teacher to Class</DialogTitle>
                <DialogDescription>Select a teacher to assign to this class.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <Select value={selectedTeacherId} onValueChange={setSelectedTeacherId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a teacher" />
                  </SelectTrigger>
                  <SelectContent>
                    {teachers?.map((teacher) => {
                      const isAlreadyAssigned = classDetail?.teachers?.some((t) => t.id === teacher.id);
                      return (
                        <SelectItem key={teacher.id} value={teacher.id} disabled={isAlreadyAssigned}>
                          {teacher.name} {isAlreadyAssigned ? "(Already assigned)" : ""}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
                <div className="flex justify-end gap-2 pt-4">
                  <Button variant="outline" onClick={() => setIsAssignTeacherOpen(false)}>Cancel</Button>
                  <Button 
                    onClick={() => selectedTeacherId && handleAssignTeacher(selectedTeacherId)}
                    disabled={!selectedTeacherId || assignTeacher.isPending}
                  >
                    {assignTeacher.isPending ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Assigning...</> : "Assign"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent>
          {classDetail?.teachers && classDetail.teachers.length > 0 ? (
            <div className="space-y-2">
              {classDetail.teachers.map((teacher: any) => (
                <div key={teacher.id} className="flex items-center justify-between p-3 border rounded-lg bg-muted/30">
                  <span className="font-medium">{teacher.name}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleUnassignTeacher(teacher.id)}
                    disabled={unassignTeacher.isPending}
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No teachers assigned to this class yet.</p>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold tracking-tight">Students</h2>
          <p className="text-sm text-muted-foreground">Manage the class roster</p>
        </div>
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-2" /> Add Student</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Student</DialogTitle>
              <DialogDescription>Enroll a new student in this class.</DialogDescription>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField control={form.control} name="name" render={({ field }) => (
                  <FormItem><FormLabel>Full Name</FormLabel><FormControl><Input placeholder="John Smith" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="rollNumber" render={({ field }) => (
                  <FormItem><FormLabel>Roll Number</FormLabel><FormControl><Input placeholder="STU-001" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <div className="flex justify-end pt-4">
                  <Button type="submit" disabled={createStudent.isPending}>
                    {createStudent.isPending ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Adding...</> : "Add Student"}
                  </Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="border rounded-lg bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Roll Number</TableHead>
              <TableHead>Face Embedded</TableHead>
              <TableHead className="text-center">Lectures Attended</TableHead>
              <TableHead className="w-[220px] text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {studentsLoading ? (
               Array.from({ length: 3 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-4 w-[150px]" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-[100px]" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-[100px]" /></TableCell>
                  <TableCell className="text-center"><Skeleton className="h-4 w-[40px] mx-auto" /></TableCell>
                  <TableCell className="text-right"><Skeleton className="h-8 w-32 ml-auto" /></TableCell>
                </TableRow>
              ))
            ) : students?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-32 text-center">
                  <div className="flex flex-col items-center justify-center text-muted-foreground">
                    <GraduationCap className="h-8 w-8 mb-2 opacity-50" />
                    <p>No students enrolled yet</p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              students?.map((student) => (
                <TableRow key={student.id}>
                  <TableCell className="font-medium">{student.name}</TableCell>
                  <TableCell>{student.rollNumber}</TableCell>
                  <TableCell>
                    {student.hasEmbedding ? (
                      <span className="flex items-center text-sm text-green-600 font-medium">
                        <CheckCircle2 className="w-4 h-4 mr-1" /> Yes
                      </span>
                    ) : (
                      <span className="flex items-center text-sm text-muted-foreground">
                        <XCircle className="w-4 h-4 mr-1" /> No
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-center font-medium">
                    {student.attendedLectures}/{student.totalLectures}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2 flex-nowrap">
                      <Button
                        variant={student.hasEmbedding ? "outline" : "secondary"}
                        size="sm"
                        onClick={() => {
                          setSelectedStudent({ id: student.id, name: student.name });
                          setIsFaceModalOpen(true);
                        }}
                      >
                        <Camera className="w-4 h-4 mr-1" />
                        {student.hasEmbedding ? "Update Face" : "Register Face"}
                      </Button>

                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive/10 hover:text-destructive">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Remove {student.name}?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This will remove the student from the class and delete their attendance records.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={() => handleDelete(student.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                              Remove
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <AdminRegisterFaceModal
        isOpen={isFaceModalOpen}
        onClose={() => {
          setIsFaceModalOpen(false);
          setSelectedStudent(null);
        }}
        studentId={selectedStudent?.id || null}
        studentName={selectedStudent?.name || ""}
        classId={classId}
      />
    </div>
  );
}

function AdminRegisterFaceModal({
  isOpen,
  onClose,
  studentId,
  studentName,
  classId,
}: {
  isOpen: boolean;
  onClose: () => void;
  studentId: string | null;
  studentName: string;
  classId: string;
}) {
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

  useEffect(() => {
    const video = videoRef.current;
    if (!isOpen || !stream || !video) return;

    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }

    const tryPlay = async () => {
      try {
        await video.play();
      } catch (e) {
        console.debug("admin register-face video.play failed", e);
      }
    };

    tryPlay();
  }, [isOpen, stream]);

  const startCamera = async () => {
    setStatus("loading-models");
    setErrorMsg("");
    try {
      await loadModels();
      const mediaStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      setStream(mediaStream);
      setStatus("ready");
    } catch (err: any) {
      console.error("Camera error:", err);
      setStatus("error");
      if (err.name === "NotAllowedError") setErrorMsg("Camera permission denied. Please allow camera access.");
      else if (err.name === "NotFoundError") setErrorMsg("No camera found on this device.");
      else if (err.name === "NotReadableError") setErrorMsg("Camera is in use by another application.");
      else setErrorMsg("Could not access camera. Ensure you are on HTTPS or localhost.");
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }
  };

  const captureFace = async () => {
    if (!videoRef.current || !studentId) return;

    setStatus("capturing");
    try {
      const video = videoRef.current;
      if (video.readyState < 2) {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }

      const descriptor = await detectFaceDescriptor(video);
      if (!descriptor) {
        setStatus("error");
        setErrorMsg("No face detected. Please look straight into the camera and ensure good lighting.");
        setTimeout(() => setStatus("ready"), 3000);
        return;
      }

      registerEmbedding.mutate(
        {
          id: studentId,
          data: { embedding: Array.from(descriptor) },
        },
        {
          onSuccess: () => {
            setStatus("success");
            queryClient.invalidateQueries({ queryKey: getListClassStudentsQueryKey(classId) });
            toast({ title: "Face registered successfully" });
            setTimeout(() => onClose(), 1500);
          },
          onError: (err: any) => {
            setStatus("error");
            console.error("Embedding error:", err);
            const errorMessage = err?.response?.data?.message || err?.message || "Failed to save face data.";
            setErrorMsg(errorMessage);
            setTimeout(() => setStatus("ready"), 3000);
          },
        },
      );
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
              <Button variant="outline" size="sm" className="mt-4" onClick={startCamera}>
                Try Again
              </Button>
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
            style={{ transform: "scaleX(-1)" }}
          />
          <div className="absolute inset-0 border-[3px] border-dashed border-white/40 m-8 rounded-[100%] pointer-events-none" />
        </div>

        <div className="flex flex-col sm:flex-row gap-2 mt-4 sm:justify-end">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={captureFace} disabled={status !== "ready"}>
            {status === "capturing" || registerEmbedding.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Processing...
              </>
            ) : (
              <>
                <Camera className="w-4 h-4 mr-2" /> Capture Face
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
