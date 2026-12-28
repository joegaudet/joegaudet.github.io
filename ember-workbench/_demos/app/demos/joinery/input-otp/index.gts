// The input-otp-demo example of the guide, as in the picture.
import { InputOTP } from '@ember-joinery/ember'
import Stage from '../_kit/stage.gts'

<template>
  <Stage>
    <InputOTP @maxLength={{6}} @defaultValue="123456" as |otp|>
      <otp.Group>
        <otp.Slot @index={{0}} />
        <otp.Slot @index={{1}} />
        <otp.Slot @index={{2}} />
        <otp.Slot @index={{3}} />
        <otp.Slot @index={{4}} />
        <otp.Slot @index={{5}} />
      </otp.Group>
    </InputOTP>
  </Stage>
</template>
