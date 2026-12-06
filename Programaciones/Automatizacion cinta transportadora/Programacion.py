#!/usr/bin/python
# -*- coding: utf-8 -*-

#////////////////////////////////////////////////////////////////////////////////////
#//   AUTOR: ADRIÁN SAN JOSÉ TORICES                                   Abril/2023
#////////////////////////////////////////////////////////////////////////////////////
#//   PROGRAMA: Proyecto AI                         VERSIÓN: 1.0      
#//   DISPOSITIVO: Broadcom BCM2837B0, Cortex-A53 (ARMv8) 64-bit SoC                              
#//   Versión Python:   3.9.2                             
#//   TARJETA DE APLICACIÓN: Raspberry Pi 4                   
#////////////////////////////////////////////////////////////////////////////////////
#                              EXPLICACIÓN DEL PROGRAMA
#////////////////////////////////////////////////////////////////////////////////////
#
# El control del útil se realizará mediante voz. Además, te irá guiando durante todo
# el proceso.
#
# Diga "INICIAR PROYECTO" para poner en funcionamiento el útil.
# Mediante reconocimiento facial el usuario será identificado.
# Si el usuario es reconocido se iniciará el reconocimiento de objeto.
# Coloque de objeto en la cinta y pronuncie "MARCHA" o "PARO" para poner en funcionamiento la cinta.
# Una vez el objeto sea identificado, será extraído al pronunciar "MARCHA" y el proceso se reiniciará.

#////////////////////////////////////////////////////////////////////////////////////
# IMPORTAR LIBRERÍAS E INSTANCIAR CLASES
#////////////////////////////////////////////////////////////////////////////////////

import cv2                      # OpenCV.
import face_recognition         # Reconocimiento facial.
import paho.mqtt.client as mqtt 
from time import sleep          # Tiempo.
import numpy as np              # Sirve para trabajar con matrices, vectores, etc...
                                # y asignamos un alias 'np'.
import os                       # Interfaces misceláneas del sistema operativo.
from gtts import gTTS           # Convertir de texto a voz.
import speech_recognition as sr # Convertir de voz a texto.

from multiprocessing import Process, Value  # Multiproceso.
import RPi.GPIO as GPIO             # Control de los GPIO.
from translate import Translator    # Traductor.


#////////////////////////////////////////////////////////////////////////////////////
# VARIABLES GLOBALES
#////////////////////////////////////////////////////////////////////////////////////
nombre = "Usuario no reconocido"

Rele_Cinta = 17
Rele_Luces = 27

cocoSSD_en = ""
reiniciar = ""


#////////////////////////////////////////////////////////////////////////////////////
# CONFIGURACION DEL MICRÓFONO
#////////////////////////////////////////////////////////////////////////////////////

# Configura el reconocimiento de voz
r = sr.Recognizer()

# Configura el micrófono como fuente de audio
mic = sr.Microphone()

#////////////////////////////////////////////////////////////////////////////////////
# CONFIGURACIÓN MQTT PUBLICADOR
#////////////////////////////////////////////////////////////////////////////////////

broker_address = "localhost"
broker_port = 1883

client = mqtt.Client()
client.connect(broker_address, broker_port)

#////////////////////////////////////////////////////////////////////////////////////
# CONFIGURACIÓN DE LA CAMARA DE RECONOCIMIENTO FACIAL
#////////////////////////////////////////////////////////////////////////////////////

#Iniciar la webcam:
#webcam = cv2.VideoCapture(0)
webcam = cv2.VideoCapture("http://192.168.194.3:9096/video")
# NOTA: Si no funciona puedes cambiar el índice '0' por otro, o cambiarlo por la dirección de tu webcam.

#webcam.set(3,1280)
#webcam.set(4,720)

#////////////////////////////////////////////////////////////////////////////////////
# CONFIGURACIÓN DEL RECONOCIMIENTO FACIAL
#////////////////////////////////////////////////////////////////////////////////////

Usuario1 = "Adrián"
Usuario2 = "Dwayne Johnson"
Usuario3 = "Luis"

#Cargar la imagen de ejemplo con nuestro rostro:
imagen_personal = face_recognition.load_image_file("/home/pi/Programas/Proyecto_AI/Fotos/foto_personal.jpg")
imagen_usuario2 = face_recognition.load_image_file("/home/pi/Programas/Proyecto_AI/Fotos/Usuario2.jpg")
imagen_usuario3 = face_recognition.load_image_file("/home/pi/Programas/Proyecto_AI/Fotos/Usuario3.jpg")

    
#Extraer los 'encodings' que caracterizan nuestro rostro:
personal_encodings = face_recognition.face_encodings(imagen_personal)[0]
usuario2_encodings = face_recognition.face_encodings(imagen_usuario2)[0]
usuario3_encodings = face_recognition.face_encodings(imagen_usuario3)[0]
    
#Definir un array con los encodings y nuestro nombre:
encodings_conocidos = [
    personal_encodings, usuario2_encodings, usuario3_encodings
]

nombres_conocidos = [
    Usuario1, Usuario2, Usuario3
]
    # NOTA: Como solo queremos identificarnos a nosotros mismos, en realidad no sería necesario definir un array.
    # Lo he hecho así para imitar la estructura del código del ejemplo anterior, y para que sea fácil añadir
    # nuevos rostros (vuestra pareja o hijos, por ejemplo).
   
    
#Cargar una fuente de texto:
font = cv2.FONT_HERSHEY_COMPLEX
    
    
# Identificar rostros es un proceso costoso. Para poder hacerlo en tiempo real sin que haya retardo
# vamos a reducir el tamaño de la imagen de la webcam. Esta variable 'reduccion' indica cuanto se va a reducir:
reduccion = 6 #Con un 5, la imagen se reducirá a 1/5 del tamaño original
    
#Recordamos al usuario cuál es la tecla para salir:
#print("\nRecordatorio: pulsa 'ESC' para cerrar.\n")

#////////////////////////////////////////////////////////////////////////////////////
# CONFIGURACIÓN DE LOS GPIO
#////////////////////////////////////////////////////////////////////////////////////

GPIO.setmode(GPIO.BCM)

GPIO.setup(Rele_Luces, GPIO.OUT)
GPIO.setup(Rele_Cinta, GPIO.OUT)

GPIO.output(Rele_Luces, False)
GPIO.output(Rele_Cinta, False)

#////////////////////////////////////////////////////////////////////////////////////
# FUNCIONES
#////////////////////////////////////////////////////////////////////////////////////

#====================================================================================
# LIMPIAR IMÁGENES Y TEXTO DASHBOARD NODE-RED
#====================================================================================

def limpiarDashboard():

    client = mqtt.Client()
    client.connect(broker_address, broker_port)
    # Formato: client.publish("topic", "Mensaje")
    client.publish("coco_SSD_es", "")   # Limpia el nombre del objeto en el Dashboard.

    client = mqtt.Client()
    client.connect(broker_address, broker_port)
    # Formato: client.publish("topic", "Mensaje")
    client.publish("limpiar_dashboard", "blanco")   # Limpia la imagen del objeto y el usuario.

    client = mqtt.Client()
    client.connect(broker_address, broker_port)
    # Formato: client.publish("topic", "Mensaje")
    client.publish("persona", "")   # Limpia el nombre del usuario en el Dashboard.

#====================================================================================
# MOSTRAR U OCULTAR ICONO DE RECONOCIMIENTO DE VOZ DASHBOARD NODE-RED
#====================================================================================

def iconoVoz(mostrar_ocultar):

    client = mqtt.Client()
    client.connect(broker_address, broker_port)
    # Formato: client.publish("topic", "Mensaje")
    client.publish("reconocimiento_voz", mostrar_ocultar)   # Muestra u oculta icono de voz dashboard.

#====================================================================================
# REPRODUCCIÓN DE TEXTO
#====================================================================================
#Convierte el texto a audio.

def textoAudio(mensaje):
    
    tts = gTTS((mensaje), lang="es-ES")
    tts.save('Proyecto_AI.mp3')

    os.system('mpg123 -q Proyecto_AI.mp3') # Reproduce el archivo de audio.

#====================================================================================
# RECEPCIÓN MENSAJE MQTT
#====================================================================================
# Recibe el nombre del objeto detectectado en Node Red.

def on_message(client, userdata, message):

    #print(str(message.payload.decode("utf-8")))
    global cocoSSD_en
    cocoSSD_en = message.payload.decode("utf-8")

    client.disconnect()

#====================================================================================
# DETECCIÓN DE MOVIMIENTO MULTIPROCESO
#====================================================================================
# Permite realizar varios procesos a la vez. En este caso, se va a realizar la 
# detección de movimiento a la vez que se reconoce la voz.

def deteccion_movimiento_process(objeto_detectado):

    # Se inicializa la cámara entro del multiproceso ya que fuera da problemas.
    webcam_id = 0
    cap = cv2.VideoCapture(webcam_id)

    cap.set(3, 1024)
    cap.set(4, 768)
    
    ret,prev=cap.read()
    prevG=cv2.cvtColor(prev,cv2.COLOR_RGB2GRAY)
    kernel=np.ones((5,5),np.uint8)
    font=cv2.FONT_HERSHEY_SIMPLEX
    PrevCen=np.array([0,0])

    while(cap.isOpened()):

        # Capture frame-by-frame
        ret,next1 = cap.read()  # Si se están recibiendo imagenes 'ret'=True.

        if ret == True:

            nextG=cv2.cvtColor(next1,cv2.COLOR_RGB2GRAY)
            flow=np.array(abs(np.array(nextG,np.float32)-np.array(prevG,np.float32)),np.uint8)
            
            #Mostramos las imágenes
            #cv2.imshow('flow',flow)
            rang=cv2.inRange(flow,20,255)
            
            
            #cv2.imshow('rang',rang)
            opening=cv2.morphologyEx(rang,cv2.MORPH_OPEN,kernel)
            closing=cv2.morphologyEx(opening,cv2.MORPH_CLOSE,kernel)
            #cv2.imshow('closing',closing)

            contours,_=cv2.findContours(closing,1,2) # Detecta los contornos

            M=[0,0]
            n=0
            for cnt in contours:            
                x,y,w,h=cv2.boundingRect(cnt) # Extrae los valores del punto inicial(x,y) 
                                            # y el ancho 'w' y alto'h'del rectángulo que va a dibujar

                if w>90 and h>90 and w<500 and h<500:  # Se aplica un filtro más y eliminamos el ruido
                                                       # si el ancho y alto están entre 90 y 500
                    # Hallamos el centro de todos los contornos detectados
                    M[0]+=x+float(w)/2  
                    M[1]+=y+float(h)/2
                    n+=1
            
            if M[0]!=0 and M[1]!=0:            
                M=np.array(M)
                NewCen=PrevCen+0.9*(M-PrevCen)
                cntX=int(NewCen[0]/n)
                cntY=int(NewCen[1]/n)
                
                # Crea un círculo en el punto obtenido.
                cv2.circle(next1,(cntX,cntY),5,(130,50,200),-1)
                cv2.putText(next1,str(cntX)+','+str(cntY),(cntX+10,cntY+10),font,1,(130,50,200),1)
                
                # Cuando el objeto traspasa cierta coordenada, la cinta se detiene.
                if(cntX < 300):

                    cv2.destroyAllWindows()
              
                    objeto_detectado.value = True   # Variable compartida.

                    GPIO.output(Rele_Cinta, False)
                    cap.release()
                    cv2.destroyAllWindows()
                    #sys.exit()
                    break
                
                PrevCen=NewCen

            prevG=nextG
            #cv2.imshow('next',next1)


        else:
            break
        
    #cap.release()
    #cv2.destroyAllWindows()

#====================================================================================
# RECONOCIMIENTO DE VOZ MULTIPROCESO
#====================================================================================
# Permite realizar varios procesos a la vez. En este caso, se va a realizar el 
# reconocimiento de voz a la vez que detecta movimiento.

def reconocimiento_voz_process(objeto_detectado):

    # Inicializa el micŕofono.    
    r = sr.Recognizer()
    mic = sr.Microphone()
        
    while not objeto_detectado.value: # Mientras no detecte el objeto, el micrófono sigue funcionando. 
                                      # Se emplea una variable compartida.
        
        with mic as source:

            r.adjust_for_ambient_noise(source)

            print("Habla ahora: ")
            iconoVoz("True")

            #audio = r.listen(source)
            audio = r.record(source, duration = 3)

            try:

                iconoVoz("False")
                
                text = r.recognize_google(audio, language='es-ES', show_all=0)
                print(text)

                if (text == "marcha" or text == "marcha marcha" and objeto_detectado.value == False):

                    GPIO.output(Rele_Cinta, True)
                
                elif text == "paro" or text == "paro paro" or text == "faro":
                     
                     GPIO.output(Rele_Cinta, False)

            except sr.UnknownValueError:

                iconoVoz("False")
                print("No se pudo entender el audio")
            except sr.RequestError as e:
                print("Error al solicitar el reconocimiento de voz; {0}".format(e))
 
#////////////////////////////////////////////////////////////////////////////////////
# PROGRAMA PRINCIPAL
#////////////////////////////////////////////////////////////////////////////////////

limpiarDashboard()

while True:

    while True:

        limpiarDashboard()

        with mic as source:

            r.adjust_for_ambient_noise(source)  # Ajusta el nivel de ruido ambiental

            print("Habla ahora: ")
            iconoVoz("True")

            #audio = r.listen(source)  # Escucha el audio
            audio = r.record(source, duration = 4)


            # Reconoce el audio
            try:

                iconoVoz("False")
                text = r.recognize_google(audio, language='es-ES', show_all=0)
                print(text)
                
                if (text == "iniciar proyecto"):
                    
                    break
                    
            except sr.UnknownValueError:

                iconoVoz("False")
                print("No se pudo entender el audio")
            except sr.RequestError as e:
                print("Error al solicitar el reconocimiento de voz; {0}".format(e))

    #====================================================================================
    # CONFIGURACIÓN DE LOS GPIO
    #====================================================================================

    GPIO.setmode(GPIO.BCM)

    GPIO.setup(Rele_Luces, GPIO.OUT)
    GPIO.setup(Rele_Cinta, GPIO.OUT)

    GPIO.output(Rele_Luces, False)
    GPIO.output(Rele_Cinta, False)

    while True:

        nombre = "Usuario no reconocido"
        objeto_detectado = False
        reiniciar = ""

        while nombre == "Usuario no reconocido":

            limpiarDashboard()

            #====================================================================================
            # ACCIÓN DE CAPTURAR ROSTRO
            #====================================================================================

            textoAudio("Hola, coloque el rostro delante de la cámara y diga de forma clara: ¡PATATA!, para iniciar el reconocimiento facial.")
            
            while True:
                with mic as source:
                    
                    r.adjust_for_ambient_noise(source)  # Ajusta el nivel de ruido ambiental
                    print("Habla ahora: ")

                    iconoVoz("True")

                    #audio = r.listen(source)  # Escucha el audio
                    audio = r.record(source, duration = 4)


                    # Reconoce el audio
                    try:

                        iconoVoz("False")

                        text = r.recognize_google(audio, language='es-ES', show_all=0)
                        print(text)
                        
                        if (text == "patata" or text == "patata patata" or text == "batata"):
                            
                            break
                            
                    except sr.UnknownValueError:

                        iconoVoz("False")
                        print("No se pudo entender el audio")
                    except sr.RequestError as e:
                        print("Error al solicitar el reconocimiento de voz; {0}".format(e))
            
            
            #===================================================================================
            # RECONOCIMIENTO FACIAL
            #===================================================================================

            textoAudio("Iniciando reconocimiento facial")

            webcam.release()
            webcam = cv2.VideoCapture("http://192.168.194.3:9096/video")

            try:
                
                # Iniciamos un loop infinito
                
                while True:
                
                    #Definimos algunos arrays y variables:
                    loc_rostros = [] #Localizacion de los rostros en la imagen
                    encodings_rostros = [] #Encodings de los rostros
                    nombres_rostros = [] #Nombre de la persona de cada rostro
                    nombre = "" #Variable para almacenar el nombre

                    #Capturamos una imagen con la webcam:
                    valido, img = webcam.read()

                    #Si la imagen es válida (es decir, si se ha capturado correctamente), continuamos:
                    if valido:
                
                        #La imagen está en el espacio de color BGR, habitual de OpenCV. Hay que convertirla a RGB:
                        img_rgb = img[:, :, ::-1]
                
                        #Reducimos el tamaño de la imagen para que sea más rápida de procesar:
                        img_rgb = cv2.resize(img_rgb, (0, 0), fx=1.0/reduccion, fy=1.0/reduccion)
                
                        #Localizamos cada rostro de la imagen y extraemos sus encodings:
                        loc_rostros = face_recognition.face_locations(img_rgb)
                        encodings_rostros = face_recognition.face_encodings(img_rgb, loc_rostros)
                
                        #Recorremos el arraAdriany de encodings que hemos encontrado:
                        for encoding in encodings_rostros:
                
                            #Buscamos si hay alguna coincidencia con algún encoding conocido:
                            coincidencias = face_recognition.compare_faces(encodings_conocidos, encoding)
                
                            #El array 'coincidencias' es ahora un array de booleanos. Si contiene algun 'True', es que ha habido alguna coincidencia:
                            if True in coincidencias:
                                nombre = nombres_conocidos[coincidencias.index(True)]
                
                            #Si no hay ningún 'True' en el array 'coincidencias', no se ha podido identificar el rostro:
                            else:
                                nombre = "Usuario no reconocido"
                
                            #Añadir el nombre de la persona identificada en el array de nombres:
                            nombres_rostros.append(nombre)

                        """            cocoSSD_es = cocoSSD_es.

                        #Dibujamos un recuadro rojo alrededor de los rostros desconocidos, y uno verde alrededor de los conocidos:
                        for (top, right, bottom, left), nombre in zip(loc_rostros, nombres_rostros):
                            
                            #Deshacemos la reducción de tamaño para tener las coordenadas de la imagen original:
                            top = top*reduccion
                            right = right*reduccion or nombre == Usuario2 or nombre or Usuario3
                            bottom = bottom*reduccion
                            left = left*reduccion
                
                            #Cambiar de color según si se ha identificado el rostro:
                            if nombre != "???":
                                color = (0,255,0)
                            else:
                                color = (0,0,255)
                
                            #Dibujar un rectángulo alrededor de cada rostro identificado, y escribir el nombre:
                            cv2.rectangle(img, (left, top), (right, bottom), color, 2)
                            cv2.rectangle(img, (left, bottom - 40), (right, bottom), color, -1)
                            cv2.putText(img, nombre, (left, bottom - 6), font, 0.8, (0,0,0), 1)

                            #client.publish("topic", "Mensaje")
                            #client.publish("persona", nombre)
                
                        #Mostrar el resultado en una ventana:
                        cv2.imshow('Output', img)
                        """
                        
                        if (nombre == Usuario1 or nombre == Usuario2 or nombre == Usuario3):

                            webcam.release()
                            
                            client = mqtt.Client()
                            client.connect(broker_address, broker_port)
                            # Formato: client.publish("topic", "Mensaje")
                            client.publish("persona", nombre)

                            textoAudio("¡Bienvenido:  " + nombre + "!. Un placer volver a verte")
                            
                            
                            break

                        elif (nombre == "Usuario no reconocido"):

                            client = mqtt.Client()
                            client.connect(broker_address, broker_port)
                            # Formato: client.publish("topic", "Mensaje")
                            client.publish("persona", "Usuario no reconocido")

                            webcam.release()

                            textoAudio("Usuario no reconocido, por favor, realice otro intento. ¿Si no es reconocido?: ¡RETÍRESE Y NO MOLESTE!. Gracias")
                            break                
                        

                        #Salir con 'ESC'
                        k = cv2.waitKey(5) & 0xFF
                        if k == 27:
                            cv2.destroyAllWindows()
                            break

            except KeyboardInterrupt:         #Si el usuario pulsa CONTROL+C entonces...
                print("El usuario ha pulsado Ctrl+C...")
            except:
                print("error inesperado")
            finally:
                webcam.release()
                cv2.destroyAllWindows()

        #==================================================================================
        # DETECCIÓN DE MOVIMIENTO CON COORDENADAS Y RECONOCIMIENTO DE VOZ MULTIPROCESO
        #==================================================================================
        
        textoAudio("Por favor, coloque el objeto en la cinta transportadora, de modo que, la parte superior del objeto corresponda con su superficie más característica.")
        textoAudio("Pronuncie de forma clara, ¡MARCHA! o ¡PARO!, para poner en funcionamiento o detener la cinta.")
        textoAudio("De todas formas, cuando el objeto sea detectado, la cinta se detendrá automaticamente.")

        GPIO.output(Rele_Luces, True)

        sleep(1)

        # Multiproceso, ejecuta dos acciones a la vez.
        if __name__ == '__main__':
            
            objeto_detectado = Value('b', False) # Creamos una variable compartida.
                                                 # Las variables globales no funcionan para comunicar ambos procesos.

            video_t = Process(target=deteccion_movimiento_process, args=(objeto_detectado,))
            voz_t = Process(target=reconocimiento_voz_process, args=(objeto_detectado,))

            video_t.start()
            voz_t.start()
    

            video_t.join()

            textoAudio("Objeto detectado.")

            voz_t.join()
        #cap.release()
        #cv2.destroyAllWindows()
        
        sleep(1)
        
        #====================================================================================
        # CAPTURAR IMAGEN DEL OBJETO EN NODE-RED
        #====================================================================================
        
        client = mqtt.Client()
        client.connect(broker_address, broker_port)
        # Formato: client.publish("topic", "Mensaje")
        client.publish("foto_objeto", True)

        textoAudio("Iniciando reconocimiento del objeto.")

        #====================================================================================
        # RECIBIR NOMBRE DEL OBJETO DEL COCO SSD
        #====================================================================================

        client = mqtt.Client() 
        client.connect(broker_address, broker_port, 60) 
        client.subscribe("coco_ssd") # Subscripción al topic
        client.on_message = on_message

        client.loop_forever()

        #====================================================================================
        # ENVIAR INFORMACIÓN AL NODE-RED Y REPRODUCCIÓN DEL OBJETO IDENTIFICADO
        #====================================================================================

        trad = Translator(from_lang = "english", to_lang= "spanish")
        
        if cocoSSD_en == "":

            client = mqtt.Client()
            client.connect(broker_address, broker_port)
            # Formato: client.publish("topic", "Mensaje")
            client.publish("coco_SSD_es", "Objeto no identificado")

            textoAudio("Objeto no identificado")
        
        else:

            if (cocoSSD_en == "car"):

                cocoSSD_en = "Car"


            cocoSSD_es = str(trad.translate(cocoSSD_en))    # Traduce y convierte a String la información recibida.
            
            #print(cocoSSD_en)
            #print(cocoSSD_es)

            cocoSSD_es = cocoSSD_es.replace("el ", "").replace("la ", "") # En algunas traducciones añade "el " o "la ". Las eliminamos.

            #print(cocoSSD_es)

            client = mqtt.Client()
            client.connect(broker_address, broker_port)
            # Formato: client.publish("topic", "Mensaje")
            client.publish("coco_SSD_es", cocoSSD_es.capitalize()) # Cambia la primera letra a mayúscula. Para el Dasboard de Node RED

            textoAudio(("Al ojeto identificado se le llama habitualmente: ¡") + cocoSSD_es + ("!."))

        #====================================================================================
        # EXTRAER OBJETO
        #====================================================================================

        textoAudio("Por favor, pronuncie de forma clara, ¡MARCHA!, para iniciar el proceso de extracción.")
        
        while True:

            with mic as source:

                r.adjust_for_ambient_noise(source)  # Ajusta el nivel de ruido ambiental
                print("Habla ahora: ")

                iconoVoz("True")

                #audio = r.listen(source)  # Escucha el audio
                audio = r.record(source, duration = 3)


                # Reconoce el audio
                try:

                    iconoVoz("False")

                    text = r.recognize_google(audio, language='es-ES', show_all=0)
                    print(text)
                    
                    if (text == "marcha" or text == "marcha marcha"):
                        
                        break
                        
                except sr.UnknownValueError:

                    iconoVoz("False")
                    print("No se pudo entender el audio")
                except sr.RequestError as e:
                    print("Error al solicitar el reconocimiento de voz; {0}".format(e))
        
        
        textoAudio("Iniciando proceso de extracción.")
        GPIO.output(Rele_Luces, False)
        GPIO.output(Rele_Cinta, True)

        sleep(12)
        GPIO.output(Rele_Cinta, False)

        textoAudio("Objeto extraido, proceso finalizado.")

        if cocoSSD_en == "":

            textoAudio("El objeto no fue identificado. Esto puede deberse a que no se encuentra en nuestra librería, o a la orientación del objeto.")
            textoAudio("Si no es mucha molestia, por favor, pruebe a cambiar la orientación y repíta el proceso.")

        limpiarDashboard()

        #====================================================================================
        # REPETIR EL PROCESO O PONER EN SUSPENSIÓN EL ÚTIL
        #====================================================================================
        
        textoAudio("¿Desea repetir el proceso? Pronuncie claramente: ¡SÍ! o ¡NO!.")

        while True:

            with mic as source:

                r.adjust_for_ambient_noise(source)  # Ajusta el nivel de ruido ambiental
                print("Habla ahora: ")

                iconoVoz("True")

                #audio = r.listen(source)  # Escucha el audio
                audio = r.record(source, duration = 3)


                # Reconoce el audio
                try:

                    iconoVoz("False")

                    reiniciar = r.recognize_google(audio, language='es-ES', show_all=0)
                    print(reiniciar)
                    
                    if (reiniciar == "si" or reiniciar == "si si" or reiniciar == "no" or reiniciar == "no no"):
                        
                        break
                        
                except sr.UnknownValueError:

                    iconoVoz("False")
                    print("No se pudo entender el audio")
                except sr.RequestError as e:
                    print("Error al solicitar el reconocimiento de voz; {0}".format(e))

        if reiniciar == "no" or reiniciar == "no no":

            textoAudio("Sabía que algún día llegaría nuestra despedida, que pases un buen día.")

            break


    GPIO.cleanup()
    cv2.destroyAllWindows()

# © 2022 Adrián San José Torices
