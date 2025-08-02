import { useState, useEffect } from 'react'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Loader2, Mail, Shield, CheckCircle2 } from 'lucide-react'
import type { EmailProof } from 'porto/ZkEmailActions'
import { generateEmailVerificationCode, isEmailVerified } from 'porto/ZkEmailActions'
import { hashEmail, createVerificationCode } from 'porto/ZkEmail'
import { client } from '~/lib/client'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'
import { Progress } from '~/components/ui/progress'

interface ZkEmailVerificationProps {
  email: string
  account: `0x${string}`
  onVerified: (emailHash: `0x${string}`, proof: EmailProof) => void
  onCancel?: () => void
}

export function ZkEmailVerification({ 
  email, 
  account, 
  onVerified,
  onCancel 
}: ZkEmailVerificationProps) {
  const [verificationCode, setVerificationCode] = useState('')
  const [step, setStep] = useState<'send' | 'verify' | 'proof' | 'complete'>('send')
  const [proofProgress, setProofProgress] = useState(0)
  const [generatedCode, setGeneratedCode] = useState<string>('')

  const emailHash = hashEmail(email)

  // Check if email is already verified
  useEffect(() => {
    const checkVerification = async () => {
      const verified = await isEmailVerified(client, {
        account: { address: account, type: 'porto' },
        emailHash,
      })
      if (verified) {
        setStep('complete')
      }
    }
    checkVerification()
  }, [account, emailHash])

  // Send verification email
  const sendEmailMutation = useMutation({
    mutationFn: async () => {
      // Generate verification code
      const code = createVerificationCode()
      setGeneratedCode(code)

      // Generate on-chain verification code hash
      await generateEmailVerificationCode(client, {
        account: { address: account, type: 'porto' },
      })

      // In production, this would send an email via the relayer
      // For now, we'll show the code in the UI
      console.log('Verification code:', code)
      
      setStep('verify')
      return code
    },
    onError: (error) => {
      toast.error(`Failed to send verification email: ${error.message}`)
    },
  })

  // Generate zkEmail proof
  const generateProofMutation = useMutation({
    mutationFn: async () => {
      setStep('proof')
      
      // Simulate proof generation progress
      const interval = setInterval(() => {
        setProofProgress((prev) => {
          if (prev >= 100) {
            clearInterval(interval)
            return 100
          }
          return prev + 10
        })
      }, 1000)

      // In production, this would:
      // 1. Generate zkEmail proof (client or server side)
      // 2. Return the proof data
      await new Promise(resolve => setTimeout(resolve, 10000))

      const mockProof: EmailProof = {
        proof: '0x' + '00'.repeat(256) as `0x${string}`,
        publicSignals: '0x' + '00'.repeat(128) as `0x${string}`,
        emailNullifier: hashEmail(email + Date.now()),
        dkimPublicKeyHash: '0x' + '00'.repeat(32) as `0x${string}`,
      }

      setStep('complete')
      onVerified(emailHash, mockProof)
      
      return mockProof
    },
    onError: (error) => {
      toast.error(`Failed to generate proof: ${error.message}`)
      setStep('verify')
      setProofProgress(0)
    },
  })

  const handleVerifyCode = () => {
    if (verificationCode === generatedCode) {
      generateProofMutation.mutate()
    } else {
      toast.error('Invalid verification code')
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-5 w-5" />
          Email Verification
        </CardTitle>
        <CardDescription>
          Verify your email to manage devices and recovery
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {step === 'send' && (
          <>
            <div className="rounded-lg bg-muted p-4">
              <p className="text-sm">
                We'll send a verification code to:
              </p>
              <p className="font-medium">{email}</p>
            </div>
            <div className="flex gap-2">
              {onCancel && (
                <Button variant="outline" onClick={onCancel} className="flex-1">
                  Cancel
                </Button>
              )}
              <Button
                onClick={() => sendEmailMutation.mutate()}
                disabled={sendEmailMutation.isPending}
                className="flex-1"
              >
                {sendEmailMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Mail className="mr-2 h-4 w-4" />
                    Send Code
                  </>
                )}
              </Button>
            </div>
          </>
        )}

        {step === 'verify' && (
          <>
            <div className="space-y-2">
              <Label htmlFor="code">Verification Code</Label>
              <Input
                id="code"
                type="text"
                placeholder="Enter 6-digit code"
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value)}
                maxLength={6}
              />
              <p className="text-xs text-muted-foreground">
                Check your email for the verification code
              </p>
            </div>
            
            {/* Development only: show code */}
            {process.env.NODE_ENV === 'development' && (
              <div className="rounded bg-yellow-50 p-2 text-xs">
                Dev mode: Code is {generatedCode}
              </div>
            )}

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setVerificationCode('')
                  setStep('send')
                }}
                className="flex-1"
              >
                Resend
              </Button>
              <Button
                onClick={handleVerifyCode}
                disabled={verificationCode.length !== 6}
                className="flex-1"
              >
                Verify
              </Button>
            </div>
          </>
        )}

        {step === 'proof' && (
          <>
            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span>Generating zkEmail proof...</span>
                <span className="font-medium">{proofProgress}%</span>
              </div>
              <Progress value={proofProgress} />
              <p className="text-xs text-muted-foreground">
                This may take up to 30 seconds
              </p>
            </div>
            <div className="rounded-lg bg-blue-50 p-3">
              <p className="text-xs text-blue-900">
                zkEmail creates a cryptographic proof that verifies your email
                without revealing its contents
              </p>
            </div>
          </>
        )}

        {step === 'complete' && (
          <>
            <div className="flex flex-col items-center space-y-3 py-4">
              <CheckCircle2 className="h-12 w-12 text-green-600" />
              <p className="font-medium">Email Verified!</p>
              <p className="text-center text-sm text-muted-foreground">
                Your email has been verified and linked to your account
              </p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}